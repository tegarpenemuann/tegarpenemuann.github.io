---
title: "Studi Kasus Nyata (Bagian 1): Arsitektur Katalog E-Commerce & Integrasi Go (mongo-driver)"
---

# Studi Kasus Nyata (Bagian 1): Arsitektur Katalog E-Commerce & Integrasi Go (`mongo-driver`)

Sekarang kita membangun **studi kasus nyata Katalog Produk E-Commerce Multi-Kategori & Sistem Review** memakai **Go (Gin + official `go.mongodb.org/mongo-driver/mongo`) + MongoDB 7 Replica Set di Docker Compose**. Di bagian pertama ini kita merancang arsitektur, menyiapkan connection pool, auto-index, model dokumen BSON, dan endpoint pencarian katalog dengan **`$facet`**.

## Arsitektur Sistem Studi Kasus

```text
Client (Web / Mobile)
        |
        v
[ Catalog & Review API (Go + Gin :8080) ]
        |
        +--> GET /api/v1/products (Aggregation $facet: items + total + category facets)
        |
        +--> POST /api/v1/products (Spesifikasi fleksibel specs + variants embedded)
        |
        +--> POST /api/v1/products/:id/reviews (ACID Multi-Document Transaction!)
        |       1. Insert dokumen baru ke collection `reviews`
        |       2. Update atomik `rating_sum`, `review_count`, `rating_avg` di `products`
        |
        +--> Background Watcher (MongoDB Change Streams `products.Watch`)
                -> Mendeteksi perubahan harga/stok secara real-time!
```

## Struktur Proyek Studi Kasus

```text
ecommerce-mongo-catalog/
├── cmd/
│   └── api/main.go
├── internal/
│   ├── db/
│   │   └── mongo.go              # Connection pool & bootstrap index ESR + Unique
│   ├── model/
│   │   └── catalog.go            # Struct BSON Product, Variant, Review
│   └── service/
│       ├── catalog_service.go    # CRUD + pencarian $facet
│       ├── review_service.go     # ACID Multi-Document Transaction
│       └── change_watcher.go     # Real-time Change Streams watcher
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Inisialisasi modul Go:

```bash
mkdir ecommerce-mongo-catalog
cd ecommerce-mongo-catalog
go mod init github.com/username/ecommerce-mongo-catalog
go get github.com/gin-gonic/gin
go get go.mongodb.org/mongo-driver/mongo
```

## Model Dokumen BSON (`internal/model/catalog.go`)

Perhatikan `Specs map[string]any`: tiap kategori produk bisa menyimpan spesifikasi uniknya sendiri (`ram_gb`/`cpu` untuk laptop, `size`/`color` untuk sepatu) tanpa migrasi kolom!

```go
package model

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type ProductVariant struct {
	SKUVariant string `bson:"sku_variant" json:"sku_variant" binding:"required"`
	Color      string `bson:"color" json:"color" binding:"required"`
	Stock      int    `bson:"stock" json:"stock" binding:"min=0"`
}

type Product struct {
	ID          primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	SKU         string             `bson:"sku" json:"sku"`
	Name        string             `bson:"name" json:"name"`
	Category    string             `bson:"category" json:"category"`
	Price       int64              `bson:"price" json:"price"`
	Specs       map[string]any     `bson:"specs" json:"specs"`
	Variants    []ProductVariant   `bson:"variants" json:"variants"`
	Tags        []string           `bson:"tags" json:"tags"`
	RatingSum   int64              `bson:"rating_sum" json:"-"`
	ReviewCount int64              `bson:"review_count" json:"review_count"`
	RatingAvg   float64            `bson:"rating_avg" json:"rating_avg"`
	IsActive    bool               `bson:"is_active" json:"is_active"`
	CreatedAt   time.Time          `bson:"created_at" json:"created_at"`
	UpdatedAt   time.Time          `bson:"updated_at" json:"updated_at"`
}

type Review struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	ProductID primitive.ObjectID `bson:"product_id" json:"product_id"`
	UserID    string             `bson:"user_id" json:"user_id"`
	UserName  string             `bson:"user_name" json:"user_name"`
	Rating    int                `bson:"rating" json:"rating"`
	Comment   string             `bson:"comment" json:"comment"`
	CreatedAt time.Time          `bson:"created_at" json:"created_at"`
}
```

## Koneksi Pool dan Auto-Bootstrap Index (`internal/db/mongo.go`)

Satu `*mongo.Client` bersifat **thread-safe** dan sudah mengelola connection pool secara internal:

```go
package db

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"go.mongodb.org/mongo-driver/mongo/readpref"
)

func ConnectMongo(ctx context.Context, uri string) (*mongo.Client, error) {
	opts := options.Client().
		ApplyURI(uri).
		SetMaxPoolSize(50).
		SetMinPoolSize(5).
		SetConnectTimeout(10 * time.Second)

	client, err := mongo.Connect(ctx, opts)
	if err != nil {
		return nil, fmt.Errorf("gagal inisialisasi MongoDB client: %w", err)
	}
	if err := client.Ping(ctx, readpref.Primary()); err != nil {
		return nil, fmt.Errorf("gagal ping MongoDB: %w", err)
	}
	return client, nil
}

func EnsureIndexes(ctx context.Context, database *mongo.Database) error {
	products := database.Collection("products")
	if _, err := products.Indexes().CreateMany(ctx, []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "sku", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{
			// ESR Compound Index: Equality (is_active, category) -> Sort (rating_avg) -> Range (price)
			Keys: bson.D{
				{Key: "is_active", Value: 1},
				{Key: "category", Value: 1},
				{Key: "rating_avg", Value: -1},
				{Key: "price", Value: 1},
			},
		},
		{
			Keys: bson.D{{Key: "name", Value: "text"}, {Key: "tags", Value: "text"}},
		},
	}); err != nil {
		return err
	}

	reviews := database.Collection("reviews")
	_, err := reviews.Indexes().CreateMany(ctx, []mongo.IndexModel{
		{
			Keys: bson.D{{Key: "product_id", Value: 1}, {Key: "created_at", Value: -1}},
		},
		{
			// 1 user hanya boleh menulis 1 review per produk!
			Keys:    bson.D{{Key: "product_id", Value: 1}, {Key: "user_id", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
	})
	return err
}
```

## Pencarian Katalog dengan `$facet` (`internal/service/catalog_service.go`)

```go
package service

import (
	"context"
	"time"

	"github.com/username/ecommerce-mongo-catalog/internal/model"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

type CatalogFilter struct {
	Category string
	Query    string
	MaxPrice int64
	Page     int64
	Limit    int64
}

type CategoryFacet struct {
	Category string `bson:"_id" json:"category"`
	Count    int64  `bson:"count" json:"count"`
}

type CatalogPage struct {
	Items      []model.Product `json:"items"`
	Total      int64           `json:"total"`
	Categories []CategoryFacet `json:"categories"`
}

type CatalogService struct {
	products *mongo.Collection
}

func NewCatalogService(database *mongo.Database) *CatalogService {
	return &CatalogService{products: database.Collection("products")}
}

func (s *CatalogService) Create(ctx context.Context, p *model.Product) error {
	now := time.Now().UTC()
	p.ID = primitive.NewObjectID()
	p.IsActive = true
	p.CreatedAt = now
	p.UpdatedAt = now
	_, err := s.products.InsertOne(ctx, p)
	return err
}

func (s *CatalogService) Search(ctx context.Context, f CatalogFilter) (*CatalogPage, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit < 1 || f.Limit > 50 {
		f.Limit = 12
	}

	match := bson.D{{Key: "is_active", Value: true}}
	if f.Category != "" {
		match = append(match, bson.E{Key: "category", Value: f.Category})
	}
	if f.MaxPrice > 0 {
		match = append(match, bson.E{Key: "price", Value: bson.D{{Key: "$lte", Value: f.MaxPrice}}})
	}
	if f.Query != "" {
		match = append(match, bson.E{Key: "$text", Value: bson.D{{Key: "$search", Value: f.Query}}})
	}

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: match}},
		{{Key: "$facet", Value: bson.D{
			{Key: "items", Value: bson.A{
				bson.D{{Key: "$sort", Value: bson.D{{Key: "rating_avg", Value: -1}, {Key: "_id", Value: 1}}}},
				bson.D{{Key: "$skip", Value: (f.Page - 1) * f.Limit}},
				bson.D{{Key: "$limit", Value: f.Limit}},
			}},
			{Key: "meta", Value: bson.A{
				bson.D{{Key: "$count", Value: "total"}},
			}},
			{Key: "categories", Value: bson.A{
				bson.D{{Key: "$group", Value: bson.D{
					{Key: "_id", Value: "$category"},
					{Key: "count", Value: bson.D{{Key: "$sum", Value: 1}}},
				}}},
				bson.D{{Key: "$sort", Value: bson.D{{Key: "count", Value: -1}}}},
			}},
		}}},
	}

	cursor, err := s.products.Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var raw []struct {
		Items []model.Product `bson:"items"`
		Meta  []struct {
			Total int64 `bson:"total"`
		} `bson:"meta"`
		Categories []CategoryFacet `bson:"categories"`
	}
	if err := cursor.All(ctx, &raw); err != nil {
		return nil, err
	}

	result := &CatalogPage{Items: []model.Product{}, Categories: []CategoryFacet{}}
	if len(raw) > 0 {
		result.Items = raw[0].Items
		result.Categories = raw[0].Categories
		if len(raw[0].Meta) > 0 {
			result.Total = raw[0].Meta[0].Total
		}
	}
	return result, nil
}
```

## Referensi Dokumentasi Resmi

- [MongoDB Official Go Driver Documentation](https://www.mongodb.com/docs/drivers/go/current/)
- [`go.mongodb.org/mongo-driver/mongo` Package Reference](https://pkg.go.dev/go.mongodb.org/mongo-driver/mongo)

## Challenge

### Challenge 1: Kenapa Memakai `bson.D` (Bukan `bson.M`) untuk Index dan `$sort`?

Jelaskan mengapa `EnsureIndexes` dan `$sort` di atas memakai `bson.D` (slice terurut) alih-alih `bson.M` (map Go biasa).

<details>
<summary>Lihat solusi</summary>

`bson.M` adalah `map[string]any` di Go yang urutan iterasi key-nya **acak**! Pada Compound Index (`{ category: 1, rating_avg: -1, price: 1 }`) dan `$sort`, **urutan field sangat krusial**; memakai `bson.M` bisa membuat urutan index berubah-ubah setiap kali program dijalankan, sedangkan `bson.D` menjamin urutan field 100% deterministik.

</details>

### Challenge 2: Tambah Filter Spesifikasi Dinamis (`specs.ram_gb`)

Tambahkan parameter query `min_ram` di `CatalogFilter` agar user bisa memfilter laptop dengan `specs.ram_gb >= min_ram`.

<details>
<summary>Lihat solusi</summary>

Di `Search`, tambahkan ke `match`:

```go
if f.MinRAM > 0 {
	match = append(match, bson.E{
		Key:   "specs.ram_gb",
		Value: bson.D{{Key: "$gte", Value: f.MinRAM}},
	})
}
```

</details>

## Ringkasan

- `mongo-driver` mengelola connection pool secara thread-safe di balik satu `*mongo.Client`.
- `bson.D` wajib dipakai pada definisi index dan `$sort` agar urutan field selalu konsisten.
- Pipeline `$facet` mengembalikan produk terpaginasi, total count, dan kategori sidebar dalam satu round-trip MongoDB.

Lanjut ke [Studi Kasus Nyata (Bagian 2): Review Produk, ACID Multi-Document Transaction, dan Change Streams](/blog/mongodb-dasar-07-studi-kasus-review-transaksi-changestream).
