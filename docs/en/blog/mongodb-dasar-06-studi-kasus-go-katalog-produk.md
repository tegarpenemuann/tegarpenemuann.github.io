---
title: "Real-World Case Study (Part 1): E-Commerce Catalog Architecture & Go Integration (mongo-driver)"
---

# Real-World Case Study (Part 1): E-Commerce Catalog Architecture & Go Integration (`mongo-driver`)

Now we build a **real-world Multi-Category E-Commerce Product Catalog & Reviews API** using **Go (Gin + official `go.mongodb.org/mongo-driver/mongo`) + MongoDB 7 Replica Set in Docker Compose**. In this first part we lay out the architecture, configure connection pooling, bootstrap ESR + unique indexes, define BSON models, and implement **`$facet`** catalog search.

## Case Study System Architecture

```text
Client (Web / Mobile)
        |
        v
[ Catalog & Review API (Go + Gin :8080) ]
        |
        +--> GET /api/v1/products (Aggregation $facet: items + total + category facets)
        |
        +--> POST /api/v1/products (Flexible category specs + embedded variants)
        |
        +--> POST /api/v1/products/:id/reviews (ACID Multi-Document Transaction!)
        |       1. Insert new document into `reviews`
        |       2. Atomically update `rating_sum`, `review_count`, `rating_avg` on `products`
        |
        +--> Background Watcher (MongoDB Change Streams `products.Watch`)
                -> Reacts to price/stock/rating updates in real time!
```

## Case Study Project Structure

```text
ecommerce-mongo-catalog/
├── cmd/
│   └── api/main.go
├── internal/
│   ├── db/
│   │   └── mongo.go              # Connection pool & ESR/Unique index bootstrapper
│   ├── model/
│   │   └── catalog.go            # BSON structs for Product, Variant, Review
│   └── service/
│       ├── catalog_service.go    # CRUD + $facet search/pagination
│       ├── review_service.go     # ACID Multi-Document Transaction
│       └── change_watcher.go     # Real-time Change Streams watcher
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Initialize the Go module:

```bash
mkdir ecommerce-mongo-catalog
cd ecommerce-mongo-catalog
go mod init github.com/username/ecommerce-mongo-catalog
go get github.com/gin-gonic/gin
go get go.mongodb.org/mongo-driver/mongo
```

## BSON Document Models (`internal/model/catalog.go`)

Notice `Specs map[string]any`: each category stores its own attributes (`ram_gb`/`cpu` for laptops, `size`/`color` for shoes) with zero schema migrations!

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

## Connection Pooling and Index Bootstrapper (`internal/db/mongo.go`)

A single `*mongo.Client` is **thread-safe** and manages its own connection pool internally:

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
		return nil, fmt.Errorf("failed to initialize MongoDB client: %w", err)
	}
	if err := client.Ping(ctx, readpref.Primary()); err != nil {
		return nil, fmt.Errorf("failed to ping MongoDB: %w", err)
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
			// Enforce 1 review per user per product!
			Keys:    bson.D{{Key: "product_id", Value: 1}, {Key: "user_id", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
	})
	return err
}
```

## Catalog Search with `$facet` (`internal/service/catalog_service.go`)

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

## Official Documentation References

- [MongoDB Official Go Driver Documentation](https://www.mongodb.com/docs/drivers/go/current/)
- [`go.mongodb.org/mongo-driver/mongo` Package Reference](https://pkg.go.dev/go.mongodb.org/mongo-driver/mongo)

## Challenges

### Challenge 1: Why Use `bson.D` Instead of `bson.M` for Indexes and `$sort`?

Explain why `EnsureIndexes` and `$sort` above use `bson.D` (an ordered slice) rather than `bson.M` (a Go map).

<details>
<summary>Show solution</summary>

`bson.M` is a Go `map[string]any` whose key iteration order is **randomized**! For Compound Indexes (`{ category: 1, rating_avg: -1, price: 1 }`) and `$sort`, **field order is critical**; using `bson.M` can produce a different index order on every startup, whereas `bson.D` guarantees deterministic ordering.

</details>

### Challenge 2: Add a Dynamic Spec Filter (`specs.ram_gb`)

Extend `CatalogFilter` with `MinRAM` so shoppers can filter laptops where `specs.ram_gb >= min_ram`.

<details>
<summary>Show solution</summary>

Inside `Search`, append to `match`:

```go
if f.MinRAM > 0 {
	match = append(match, bson.E{
		Key:   "specs.ram_gb",
		Value: bson.D{{Key: "$gte", Value: f.MinRAM}},
	})
}
```

</details>

## Summary

- `mongo-driver` manages a thread-safe connection pool inside a single `*mongo.Client`.
- Always use `bson.D` for compound indexes and `$sort` clauses to preserve strict field ordering.
- `$facet` returns paginated products, total count, and category counts in a single MongoDB round-trip.

Next: [Real-World Case Study (Part 2): Product Reviews, ACID Multi-Document Transactions, and Change Streams](/en/blog/mongodb-dasar-07-studi-kasus-review-transaksi-changestream).
