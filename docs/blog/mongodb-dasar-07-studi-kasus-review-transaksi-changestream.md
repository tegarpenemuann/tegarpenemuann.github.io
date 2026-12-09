---
title: "Studi Kasus Nyata (Bagian 2): Review Produk, ACID Multi-Document Transaction, dan Change Streams"
---

# Studi Kasus Nyata (Bagian 2): Review Produk, ACID Multi-Document Transaction, dan Change Streams

Di bagian ini kita membangun dua fitur tingkat lanjut MongoDB yang membuat sistem e-commerce kita benar-benar siap produksi:

1. **ACID Multi-Document Transaction (`session.WithTransaction`)**: ketika user mengirim review baru, MongoDB menyimpan dokumen di collection `reviews` **sekaligus** memperbarui `rating_sum`, `review_count`, dan `rating_avg` di collection `products` secara atomik (jika salah satu gagal, keduanya di-rollback!).
2. **Real-Time Change Streams (`collection.Watch`)**: goroutine background yang mendengarkan perubahan real-time pada collection `products` (misalnya saat admin mengubah harga atau stok -> otomatis memicu log/invalidasi cache Redis!).

> **Prasyarat Penting**: baik **Multi-Document Transactions** maupun **Change Streams** membutuhkan MongoDB berjalan dalam mode **Replica Set** (`--replSet rs0`), yang kita konfigurasi lengkap di Docker Compose pada bagian 08!

## 1. Review Service dengan ACID Multi-Document Transaction (`internal/service/review_service.go`)

Perhatikan trik brilian **Aggregation Pipeline Update** di dalam transaksi: kita bisa memperbarui `rating_sum`, `review_count`, dan menghitung `rating_avg` yang baru secara atomik di sisi server MongoDB tanpa race condition!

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
	ErrAlreadyReviewed = errors.New("kamu sudah pernah menulis review untuk produk ini")
	ErrProductNotFound = errors.New("produk tidak ditemukan")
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

		// 1. Insert dokumen ke collection `reviews` (dilindungi unique index product_id + user_id)
		if _, err := s.reviews.InsertOne(sc, rev); err != nil {
			if mongo.IsDuplicateKeyError(err) {
				return nil, ErrAlreadyReviewed
			}
			return nil, err
		}

		// 2. Update atomik Computed Pattern (rating_sum, review_count, rating_avg) di `products`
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
			// Mengembalikan error di dalam WithTransaction otomatis me-ROLLBACK insert review tadi!
			return nil, ErrProductNotFound
		}

		return nil, nil
	}, txnOpts)

	if err != nil {
		return fmt.Errorf("transaksi review gagal: %w", err)
	}
	return nil
}
```

Coba bayangkan apa yang terjadi jika seseorang mengirim `product_id` palsu: langkah #1 sempat memasukkan dokumen ke `reviews`, lalu langkah #2 menemukan `MatchedCount == 0` dan mengembalikan `ErrProductNotFound`, sehingga **`WithTransaction` otomatis me-rollback langkah #1**! Database tetap 100% konsisten.

## 2. Real-Time Change Streams Watcher (`internal/service/change_watcher.go`)

Daripada melakukan *polling* ke database setiap 5 detik untuk mendeteksi perubahan harga atau produk baru, gunakan **Change Streams** yang membaca *oplog* MongoDB secara real-time:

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
	// Hanya dengarkan operasi insert dan update pada collection products
	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.D{
			{Key: "operationType", Value: bson.D{{Key: "$in", Value: bson.A{"insert", "update", "replace"}}}},
		}}},
	}

	opts := options.ChangeStream().SetFullDocument(options.UpdateLookup)
	stream, err := products.Watch(ctx, pipeline, opts)
	if err != nil {
		log.Printf("[ChangeStream] gagal memulai watcher (pastikan mode Replica Set aktif): %v", err)
		return
	}
	defer stream.Close(ctx)

	log.Println("[ChangeStream] mendengarkan perubahan real-time pada collection products...")

	for stream.Next(ctx) {
		var event struct {
			OperationType string         `bson:"operationType"`
			DocumentKey   bson.M         `bson:"documentKey"`
			FullDocument  map[string]any `bson:"fullDocument"`
		}
		if err := stream.Decode(&event); err != nil {
			log.Printf("[ChangeStream] gagal decode event: %v", err)
			continue
		}

		// Di sistem nyata: panggil redis.Del("product:" + id) atau publish event ke Kafka!
		log.Printf("[ChangeStream] op=%s id=%v sku=%v rating_avg=%v",
			event.OperationType,
			event.DocumentKey["_id"],
			event.FullDocument["sku"],
			event.FullDocument["rating_avg"],
		)
	}
}
```

## Referensi Dokumentasi Resmi

- [MongoDB Multi-Document Transactions](https://www.mongodb.com/docs/manual/core/transactions/)
- [MongoDB Change Streams](https://www.mongodb.com/docs/manual/changeStreams/)
- [MongoDB Updates with Aggregation Pipeline](https://www.mongodb.com/docs/manual/tutorial/update-documents-with-aggregation-pipeline/)

## Challenge

### Challenge 1: Kenapa `session.WithTransaction` Lebih Baik daripada Manual `StartTransaction` / `CommitTransaction`?

Jelaskan keuntungan menggunakan callback `session.WithTransaction(...)` di MongoDB Go Driver dibanding memanggil `StartTransaction` dan `CommitTransaction` secara manual.

<details>
<summary>Lihat solusi</summary>

`session.WithTransaction` secara otomatis menangani **retry pada `TransientTransactionError` dan `UnknownTransactionCommitResult`** (misalnya saat terjadi failover primary sebentar di Replica Set atau konflik tulis ringan), serta otomatis memanggil `AbortTransaction` bila callback mengembalikan error.

</details>

### Challenge 2: Melanjutkan Change Stream Setelah Container Restart (`ResumeToken`)

Jika container API restart selama 10 detik saat ada 5 update produk, bagaimana cara memastikan Change Stream tidak melewatkan 5 event tersebut ketika menyala kembali?

<details>
<summary>Lihat solusi</summary>

Simpan `stream.ResumeToken()` ke database/Redis setiap selesai memproses event, lalu saat watcher menyala lagi panggil `options.ChangeStream().SetResumeAfter(savedToken)` agar MongoDB melanjutkan pembacaan oplog persis dari titik terakhir tanpa kehilangan event!

</details>

## Ringkasan

- **`session.WithTransaction`** menjamin insert ke `reviews` dan update computed rating di `products` sukses bersama atau rollback bersama.
- **Aggregation Pipeline Update** menghitung `rating_avg` secara atomik di server MongoDB tanpa perlu `Find` -> hitung di Go -> `Update`.
- **Change Streams (`collection.Watch`)** menyediakan aliran event real-time langsung dari oplog untuk invalidasi cache atau integrasi event-driven.

Lanjut ke [Replica Set di Docker Compose, Backup (`mongodump`), Monitoring, dan Best Practices Produksi](/blog/mongodb-dasar-08-replica-set-backup-monitoring-produksi).
