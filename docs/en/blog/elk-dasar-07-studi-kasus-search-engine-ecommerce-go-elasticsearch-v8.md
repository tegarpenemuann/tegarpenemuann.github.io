---
title: "Case Study 2: E-Commerce Search Engine in Go (go-elasticsearch/v8) with Autocomplete, Fuzzy Typo Tolerance, & Faceted Aggregations"
---

# Case Study 2: E-Commerce Search Engine in Go (`go-elasticsearch/v8`) with Autocomplete, Fuzzy Typo Tolerance, & Faceted Aggregations

Beyond Centralized Logging, Elasticsearch's second superpower is acting as your application's **Full-Text Search Engine**! Imagine a shopper typing **`"arbica cofe"`** (with typos!) into your search bar:
- SQL `WHERE name ILIKE '%arbica cofe%'` -> **0 results!**
- **Elasticsearch** with **Edge N-Gram Autocomplete + Fuzzy Search (`fuzziness: "AUTO"`) + Faceted Aggregations** -> instantly returns `"Arabica Gayo Coffee 250g"` in `<10ms` along with category & brand counts for your sidebar filters!

## 1. Step 1: Install the Official Elasticsearch Go Client v8

```bash
go get github.com/elastic/go-elasticsearch/v8
```

## 2. Step 2: Custom `autocomplete` Analyzer (Edge N-Gram) on `catalog_products`

The secret to instant **Autocomplete** is slicing prefixes at **index time** using **`edge_ngram`** (`"coffee"` -> `"co"`, `"cof"`, `"coff"`, `"coffe"`, `"coffee"`), while keeping the **`standard` analyzer at search time**!

Run in Kibana Dev Tools (`http://localhost:5601/app/dev_tools/console`):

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

## 3. Step 3: Go Product Search Service (`internal/search/product_search.go`)

Notice how this Go service delivers **3 premium search features in 1 single Elasticsearch round-trip**:
1. **`multi_match` + `fuzziness: "AUTO"`**: searches `name^3` (weighted autocomplete!), `name.standard^2` (typo-tolerant fuzzy search!), and `description`.
2. **`filter`**: cached exact-match filtering for `category`, `min_price`, and `max_price`.
3. **`aggs` (Faceted Aggregations)**: returns product counts per `category` and `brand` to power dynamic e-commerce filter sidebars!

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

// IndexProduct upserts 1 product document into Elasticsearch (triggered after DB write / Kafka event).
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

// Search executes Full-Text + Autocomplete + Fuzzy + Faceted Aggregations in one call!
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

## 4. Safe Sync Architecture: PostgreSQL -> Elasticsearch

**Golden Rule:** Elasticsearch is a **secondary search index**, **NOT** your primary database (*source of truth*)! Use an **Outbox / Event-Driven** sync flow:

```mermaid
flowchart LR
    API["Go API: Create/Update Product"] -->|"1. ACID Transaction"| PG[("PostgreSQL (Source of Truth + Outbox Table)")]
    PG -->|"2. Outbox Worker / Kafka Event"| WRK["Search Indexer Worker"]
    WRK -->|"3. Upsert by Product ID"| ES[("Elasticsearch (catalog_products)")]
```

If Elasticsearch restarts or slows down, PostgreSQL writes remain 100% intact and the worker catches up cleanly seconds later!

## 5. Official References

- [Official Elasticsearch Go Client (`github.com/elastic/go-elasticsearch/v8`)](https://github.com/elastic/go-elasticsearch)
- [Elasticsearch Official Docs - `edge_ngram` Autocomplete & `fuzziness`](https://www.elastic.co/guide/en/elasticsearch/reference/current/analysis-edgengram-tokenizer.html)

---

## Mini Challenges

### Challenge 1: Why Set `search_analyzer` to `"standard"` Instead of `"autocomplete_index"`?
In `catalog_products`, `name` uses `analyzer: "autocomplete_index"` (`edge_ngram`), while `search_analyzer` is `"standard"`. What goes wrong if `search_analyzer` also uses `edge_ngram`?

<details>
<summary>Show solution</summary>

If `search_analyzer` also applied `edge_ngram`, searching `"coffee"` would slice the query itself into `"co"`, `"cof"`, `"coff"`, matching totally unrelated products starting with `"co"` like `"Computer Desk"` or `"Cotton Towel"`! Keeping `search_analyzer: "standard"` matches the full user query cleanly against indexed prefixes!

</details>

### Challenge 2: Handling Deep Pagination Past `from + size > 10000`
When a user tries to jump to page 500 (`from: 10000, size: 20`), Elasticsearch rejects it with `Result window is too large`. What official feature solves deep pagination safely?

<details>
<summary>Show solution</summary>

Use **`search_after`** (Elasticsearch's cursor pagination!) combined with **PIT (Point in Time)** and a deterministic tie-breaker sort (e.g., `["_score", "id"]`)! `search_after` jumps straight past the last seen sort values without materializing and discarding 10,000 hits in memory on every shard.

</details>

---

**Previous part:** [Part 6 - Centralized Logging in Go Clean Architecture](/en/blog/elk-dasar-06-studi-kasus-centralized-logging-go-gin-slog-filebeat) | **Next part:** [Part 8 - Production ELK Stack: ILM (Hot/Warm/Delete), Anti Mapping Explosion, Heap Tuning, & TLS/RBAC Security](/en/blog/elk-dasar-08-ilm-heap-tuning-mapping-explosion-security-produksi)
