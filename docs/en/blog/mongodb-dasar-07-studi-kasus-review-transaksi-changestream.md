---
title: "Real-World Case Study (Part 2): Product Reviews, ACID Multi-Document Transactions, and Change Streams"
---

# Real-World Case Study (Part 2): Product Reviews, ACID Multi-Document Transactions, and Change Streams

In this part we add two advanced MongoDB capabilities that elevate our e-commerce backend to production readiness:

1. **ACID Multi-Document Transactions (`session.WithTransaction`)**: when a shopper submits a review, MongoDB inserts into `reviews` **and** updates `rating_sum`, `review_count`, and `rating_avg` on `products` atomically (if either step fails, both roll back!).
2. **Real-Time Change Streams (`collection.Watch`)**: a background goroutine reacting live to changes on `products` (for instance, automatically invalidating a Redis cache or publishing events on price/rating changes!).

> **Prerequisite**: both **Multi-Document Transactions** and **Change Streams** require MongoDB to run as a **Replica Set** (`--replSet rs0`), which we wire completely in Docker Compose in part 08!

## 1. Review Service with ACID Multi-Document Transactions (`internal/service/review_service.go`)

Notice the **Aggregation Pipeline Update** inside the transaction: MongoDB recalculates `rating_sum`, `review_count`, and `rating_avg` atomically on the server with zero race conditions!

```go
package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/username/ecommerce-mongo-catalog/internal/model"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"go.mongodb.org/mongo-driver/mongo/writeconcern"
)

var (
	ErrAlreadyReviewed = errors.New("you have already reviewed this product")
	ErrProductNotFound = errors.New("product not found")
)

type ReviewService struct {
	client   *mongo.Client
	products *mongo.Collection
	reviews  *mongo.Collection
}

func NewReviewService(client *mongo.Client, database *mongo.Database) *ReviewService {
	return &ReviewService{
		client:   client,
		products: database.Collection("products"),
		reviews:  database.Collection("reviews"),
	}
}

func (s *ReviewService) AddReview(ctx context.Context, rev *model.Review) error {
	session, err := s.client.StartSession()
	if err != nil {
		return err
	}
	defer session.EndSession(ctx)

	txnOpts := options.Transaction().SetWriteConcern(writeconcern.Majority())

	_, err = session.WithTransaction(ctx, func(sc mongo.SessionContext) (any, error) {
		rev.ID = primitive.NewObjectID()
		rev.CreatedAt = time.Now().UTC()

		// 1. Insert review document (guarded by unique index on product_id + user_id)
		if _, err := s.reviews.InsertOne(sc, rev); err != nil {
			if mongo.IsDuplicateKeyError(err) {
				return nil, ErrAlreadyReviewed
			}
			return nil, err
		}

		// 2. Atomically update Computed Pattern fields on `products`
		updatePipeline := mongo.Pipeline{
			{{Key: "$set", Value: bson.D{
				{Key: "rating_sum", Value: bson.D{{Key: "$add", Value: bson.A{"$rating_sum", rev.Rating}}}},
				{Key: "review_count", Value: bson.D{{Key: "$add", Value: bson.A{"$review_count", 1}}}},
				{Key: "updated_at", Value: time.Now().UTC()},
			}}},
			{{Key: "$set", Value: bson.D{
				{Key: "rating_avg", Value: bson.D{{Key: "$round", Value: bson.A{
					bson.D{{Key: "$divide", Value: bson.A{"$rating_sum", "$review_count"}}},
					2,
				}}}},
			}}},
		}

		res, err := s.products.UpdateByID(sc, rev.ProductID, updatePipeline)
		if err != nil {
			return nil, err
		}
		if res.MatchedCount == 0 {
			// Returning an error inside WithTransaction automatically ROLLS BACK step #1!
			return nil, ErrProductNotFound
		}

		return nil, nil
	}, txnOpts)

	if err != nil {
		return fmt.Errorf("review transaction failed: %w", err)
	}
	return nil
}
```

If someone submits a non-existent `product_id`, step #1 provisionally writes the review, step #2 detects `MatchedCount == 0` and returns `ErrProductNotFound`, and **`WithTransaction` automatically aborts and rolls back step #1**!

## 2. Real-Time Change Streams Watcher (`internal/service/change_watcher.go`)

Instead of polling MongoDB every 5 seconds for price or rating updates, listen directly to MongoDB's oplog with **Change Streams**:

```go
package service

import (
	"context"
	"log"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

func WatchProductChanges(ctx context.Context, products *mongo.Collection) {
	// Listen only to insert/update/replace events on products
	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.D{
			{Key: "operationType", Value: bson.D{{Key: "$in", Value: bson.A{"insert", "update", "replace"}}}},
		}}},
	}

	opts := options.ChangeStream().SetFullDocument(options.UpdateLookup)
	stream, err := products.Watch(ctx, pipeline, opts)
	if err != nil {
		log.Printf("[ChangeStream] failed to start watcher (ensure Replica Set mode is enabled): %v", err)
		return
	}
	defer stream.Close(ctx)

	log.Println("[ChangeStream] listening for real-time changes on products...")

	for stream.Next(ctx) {
		var event struct {
			OperationType string         `bson:"operationType"`
			DocumentKey   bson.M         `bson:"documentKey"`
			FullDocument  map[string]any `bson:"fullDocument"`
		}
		if err := stream.Decode(&event); err != nil {
			log.Printf("[ChangeStream] decode error: %v", err)
			continue
		}

		// In production: call redis.Del("product:" + id) or publish an event to Kafka!
		log.Printf("[ChangeStream] op=%s id=%v sku=%v rating_avg=%v",
			event.OperationType,
			event.DocumentKey["_id"],
			event.FullDocument["sku"],
			event.FullDocument["rating_avg"],
		)
	}
}
```

## Official Documentation References

- [MongoDB Multi-Document Transactions](https://www.mongodb.com/docs/manual/core/transactions/)
- [MongoDB Change Streams](https://www.mongodb.com/docs/manual/changeStreams/)
- [MongoDB Updates with Aggregation Pipeline](https://www.mongodb.com/docs/manual/tutorial/update-documents-with-aggregation-pipeline/)

## Challenges

### Challenge 1: Why Prefer `session.WithTransaction` Over Manual `StartTransaction` / `CommitTransaction`?

Explain the reliability benefit of using the `session.WithTransaction(...)` callback in the MongoDB Go Driver.

<details>
<summary>Show solution</summary>

`session.WithTransaction` automatically handles **retries on `TransientTransactionError` and `UnknownTransactionCommitResult`** (such as brief primary elections or write conflicts in a Replica Set) and automatically invokes `AbortTransaction` whenever the callback returns an error.

</details>

### Challenge 2: Resuming a Change Stream After Container Restart (`ResumeToken`)

If your API container restarts for 10 seconds while 5 products are updated, how do you ensure the Change Stream catches up on those 5 missed events?

<details>
<summary>Show solution</summary>

Persist `stream.ResumeToken()` to Redis or MongoDB after processing each event, and on restart pass `options.ChangeStream().SetResumeAfter(savedToken)` so MongoDB resumes tailing the oplog from the exact last processed event!

</details>

## Summary

- **`session.WithTransaction`** guarantees review insertion and computed rating updates succeed together or roll back together.
- **Aggregation Pipeline Updates** recalculate `rating_avg` atomically on the database server without read-modify-write races.
- **Change Streams (`collection.Watch`)** stream live document mutations from the oplog for cache invalidation and event-driven workflows.

Next: [Replica Set in Docker Compose, Backup (`mongodump`), Monitoring, and Production Best Practices](/en/blog/mongodb-dasar-08-replica-set-backup-monitoring-produksi).
