---
title: "Studi Kasus 2: Search Engine E-Commerce di Golang (go-elasticsearch/v8) dengan Autocomplete, Fuzzy Typo Tolerance, & Faceted Aggregations"
---

# Studi Kasus 2: Search Engine E-Commerce di Golang (`go-elasticsearch/v8`) dengan Autocomplete, Fuzzy Typo Tolerance, & Faceted Aggregations

Selain untuk Centralized Logging, senjata terkuat kedua dari Elasticsearch di dunia nyata adalah menjadi **Search Engine Aplikasi**! Bayangkan user mengetik **`"kopi arbk"`** (typo!) di kotak pencarian e-commerce:
- Query SQL `WHERE name ILIKE '%kopi arbk%'` -> **0 hasil!**
- **Elasticsearch** dengan **Edge N-Gram Autocomplete + Fuzzy Search (`fuzziness: "AUTO"`) + Faceted Aggregations** -> langsung menemukan `"Kopi Arabika Gayo 250g"` dalam `<10ms` beserta jumlah produk per kategori & rentang harga!

## 1. Step 1: Install Official Elasticsearch Go Client v8

```bash
go get github.com/elastic/go-elasticsearch/v8
```

## 2. Step 2: Custom Analyzer `autocomplete` (Edge N-Gram) di Index `catalog_products`

Rahasia **Autocomplete** super cepat ala Tokopedia/Shopee adalah memotong kata di sisi **index time** menggunakan **`edge_ngram`** (`"kopi"` -> `"ko"`, `"kop"`, `"kopi"`), sedangkan saat **search time** tetap memakai `standard` analyzer!

Jalankan di Kibana Dev Tools (`http://localhost:5601/app/dev_tools/console`):

```http
PUT /catalog_products
{
  "settings": {
    "number_of_shards": 1,
    "number_of_replicas": 0,
    "analysis": {
      "filter": {
        "autocomplete_filter": {
          "type": "edge_ngram",
          "min_gram": 2,
          "max_gram": 15
        }
      },
      "analyzer": {
        "autocomplete_index": {
          "type": "custom",
          "tokenizer": "standard",
          "filter": ["lowercase", "autocomplete_filter"]
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "id":          { "type": "keyword" },
      "name":        {
        "type": "text",
        "analyzer": "autocomplete_index",
        "search_analyzer": "standard",
        "fields": {
          "standard": { "type": "text" }
        }
      },
      "description": { "type": "text" },
      "category":    { "type": "keyword" },
      "brand":       { "type": "keyword" },
      "price":       { "type": "long" },
      "rating":      { "type": "float" }
    }
  }
}
```

## 3. Step 3: Implementasi Search Service di Go (`internal/search/product_search.go`)

Perhatikan bagaimana kode Go ini menggabungkan **3 fitur premium dalam 1 panggilan HTTP** ke Elasticsearch:
1. **`multi_match` + `fuzziness: "AUTO"`**: mencari di `name` (bobot `^3`, otomatis autocomplete!), `name.standard` (fuzzy typo tolerance!), dan `description`.
2. **`filter`**: filter cepat & ter-cache untuk `category`, `min_price`, dan `max_price`.
3. **`aggs` (Faceted Aggregations)**: otomatis menghitung jumlah produk per `category` dan `brand` untuk menampilkan sidebar filter e-commerce!

```go
package search

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"

	"github.com/elastic/go-elasticsearch/v8"
)

type ProductDoc struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Description string  `json:"description"`
	Category    string  `json:"category"`
	Brand       string  `json:"brand"`
	Price       int64   `json:"price"`
	Rating      float64 `json:"rating"`
}

type SearchParams struct {
	Query    string
	Category string
	MinPrice int64
	MaxPrice int64
	Size     int
}

type FacetBucket struct {
	Key   string `json:"key"`
	Count int64  `json:"doc_count"`
}

type SearchResult struct {
	Total      int64         `json:"total"`
	Items      []ProductDoc  `json:"items"`
	Categories []FacetBucket `json:"categories"`
	Brands     []FacetBucket `json:"brands"`
}

type ProductSearchService struct {
	es    *elasticsearch.Client
	index string
}

func NewProductSearchService(esAddr string) (*ProductSearchService, error) {
	es, err := elasticsearch.NewClient(elasticsearch.Config{
		Addresses: []string{esAddr},
	})
	if err != nil {
		return nil, err
	}
	return &ProductSearchService{es: es, index: "catalog_products"}, nil
}

// IndexProduct menyimpan atau memperbarui 1 produk di Elasticsearch (dipanggil setelah DB write / Kafka event).
func (s *ProductSearchService) IndexProduct(ctx context.Context, p ProductDoc) error {
	payload, err := json.Marshal(p)
	if err != nil {
		return err
	}
	res, err := s.es.Index(
		s.index,
		bytes.NewReader(payload),
		s.es.Index.WithDocumentID(p.ID),
		s.es.Index.WithContext(ctx),
	)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.IsError() {
		return fmt.Errorf("elasticsearch index error: %s", res.String())
	}
	return nil
}

// Search menjalankan pencarian Full-Text + Autocomplete + Fuzzy + Faceted Aggregations dalam 1 query!
func (s *ProductSearchService) Search(ctx context.Context, params SearchParams) (*SearchResult, error) {
	if params.Size <= 0 || params.Size > 50 {
		params.Size = 20
	}

	must := []any{}
	if params.Query != "" {
		must = append(must, map[string]any{
			"multi_match": map[string]any{
				"query":     params.Query,
				"fields":    []string{"name^3", "name.standard^2", "description"},
				"fuzziness": "AUTO",
			},
		})
	} else {
		must = append(must, map[string]any{"match_all": map[string]any{}})
	}

	filters := []any{}
	if params.Category != "" {
		filters = append(filters, map[string]any{"term": map[string]any{"category": params.Category}})
	}
	if params.MinPrice > 0 || params.MaxPrice > 0 {
		rng := map[string]any{}
		if params.MinPrice > 0 {
			rng["gte"] = params.MinPrice
		}
		if params.MaxPrice > 0 {
			rng["lte"] = params.MaxPrice
		}
		filters = append(filters, map[string]any{"range": map[string]any{"price": rng}})
	}

	body := map[string]any{
		"size": params.Size,
		"query": map[string]any{
			"bool": map[string]any{
				"must":   must,
				"filter": filters,
			},
		},
		"aggs": map[string]any{
			"by_category": map[string]any{"terms": map[string]any{"field": "category", "size": 10}},
			"by_brand":    map[string]any{"terms": map[string]any{"field": "brand", "size": 10}},
		},
	}

	var buf bytes.Buffer
	if err := json.NewEncoder(&buf).Encode(body); err != nil {
		return nil, err
	}

	res, err := s.es.Search(
		s.es.Search.WithContext(ctx),
		s.es.Search.WithIndex(s.index),
		s.es.Search.WithBody(&buf),
	)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.IsError() {
		return nil, fmt.Errorf("elasticsearch search error: %s", res.String())
	}

	var raw struct {
		Hits struct {
			Total struct {
				Value int64 `json:"value"`
			} `json:"total"`
			Hits []struct {
				Source ProductDoc `json:"_source"`
			} `json:"hits"`
		} `json:"hits"`
		Aggregations struct {
			ByCategory struct {
				Buckets []FacetBucket `json:"buckets"`
			} `json:"by_category"`
			ByBrand struct {
				Buckets []FacetBucket `json:"buckets"`
			} `json:"by_brand"`
		} `json:"aggregations"`
	}
	if err := json.NewDecoder(res.Body).Decode(&raw); err != nil {
		return nil, err
	}

	items := make([]ProductDoc, 0, len(raw.Hits.Hits))
	for _, h := range raw.Hits.Hits {
		items = append(items, h.Source)
	}

	return &SearchResult{
		Total:      raw.Hits.Total.Value,
		Items:      items,
		Categories: raw.Aggregations.ByCategory.Buckets,
		Brands:     raw.Aggregations.ByBrand.Buckets,
	}, nil
}
```

## 4. Arsitektur Sinkronisasi Aman: PostgreSQL -> Elasticsearch

**Aturan Emas:** Elasticsearch adalah **secondary search index**, **BUKAN** database utama (*source of truth*)! Pola sinkronisasi paling aman di produksi:

```mermaid
flowchart LR
    API["Go API: Create/Update Product"] -->|"1. ACID Transaction"| PG[("PostgreSQL (Source of Truth + Outbox Table)")]
    PG -->|"2. Outbox Worker / Kafka Event"| WRK["Search Indexer Worker"]
    WRK -->|"3. Upsert by Product ID"| ES[("Elasticsearch (catalog_products)")]
```

Dengan pola **Outbox / Event-Driven**, jika Elasticsearch sedang restart atau lambat, transaksi simpan produk di PostgreSQL tetap 100% sukses dan worker otomatis mengejar sinkronisasi index beberapa detik kemudian!

## 5. Referensi Dokumentasi Resmi

- [Official Elasticsearch Go Client (`github.com/elastic/go-elasticsearch/v8`)](https://github.com/elastic/go-elasticsearch)
- [Elasticsearch Official Docs - `edge_ngram` Autocomplete & `fuzziness`](https://www.elastic.co/guide/en/elasticsearch/reference/current/analysis-edgengram-tokenizer.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa `search_analyzer` Di-Set `"standard"` dan Bukan `"autocomplete_index"`?
Di mapping `catalog_products` di atas, `name` memakai `analyzer: "autocomplete_index"` (edge_ngram), tetapi `search_analyzer: "standard"`. Apa masalahnya jika `search_analyzer` juga ikut memakai `edge_ngram`?

<details>
<summary>Lihat solusi</summary>

Jika `search_analyzer` juga memakai `edge_ngram`, saat user mengetik `"kopi"`, query ikut dipecah menjadi `"ko"`, `"kop"`, dan `"kopi"`, sehingga produk yang tidak relevan seperti `"Kompor Gas"` atau `"Koper Travel"` (karena sama-sama berawalan `"ko"`) ikut muncul di hasil pencarian! Dengan `search_analyzer: "standard"`, hanya input utuh `"kopi"` yang dicocokkan terhadap token prefix di index!

</details>

### Tantangan 2: Batas Pagination `from + size > 10000` di Elasticsearch
Jika user mencoba membuka halaman 500 (`from: 10000, size: 20`), Elasticsearch menolak dengan error `Result window is too large`. Fitur resmi apa yang wajib dipakai untuk *deep pagination* (infinite scroll ribuan halaman)?

<details>
<summary>Lihat solusi</summary>

Gunakan **`search_after`** (mirip cursor pagination di SQL!) dikombinasikan dengan **PIT (Point in Time)** dan sort unik deterministik (misal `["_score", "id"]`)! `search_after` melompat langsung setelah nilai sort dokumen terakhir tanpa harus mengumpulkan dan membuang 10.000 dokumen pertama di RAM tiap shard.

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Centralized Logging Go Clean Architecture](/blog/elk-dasar-06-studi-kasus-centralized-logging-go-gin-slog-filebeat) | **Bagian berikutnya:** [Bagian 8 - ELK Stack di Produksi: ILM (Hot/Warm/Delete), Anti Mapping Explosion, Heap Tuning, & Security TLS/RBAC](/blog/elk-dasar-08-ilm-heap-tuning-mapping-explosion-security-produksi)
