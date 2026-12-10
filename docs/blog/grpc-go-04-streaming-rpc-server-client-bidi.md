---
title: "Menguasai 3 Mode Streaming gRPC di Go: Server Streaming, Client Streaming (Upload File), & Bidirectional Streaming"
---

# Menguasai 3 Mode Streaming gRPC di Go: Server Streaming, Client Streaming (Upload File), & Bidirectional Streaming

Di sinilah gRPC benar-benar bersinar melampaui REST tradisional! Karena berjalan di atas HTTP/2, gRPC mendukung **Server Streaming**, **Client Streaming** (sangat hemat RAM untuk upload file besar!), dan **Bidirectional Streaming** secara native.

## 1. Definisi `.proto` untuk Ketiga Mode Streaming

Tambahkan ke `proto/todo/v1/todo.proto`:

```protobuf
message UploadChunk {
  oneof data {
    string filename = 1; // dikirim di chunk pertama
    bytes chunk = 2;     // potongan biner 64 KB di chunk berikutnya
  }
}

message UploadSummary {
  string filename = 1;
  int64 total_bytes = 2;
}

message ChatMessage {
  string sender = 1;
  string text = 2;
}

service StreamService {
  // 1. Server Streaming: server kirim banyak event secara berkala
  rpc StreamUpdates(ListTodosRequest) returns (stream Todo);

  // 2. Client Streaming: client upload file per potongan 64 KB
  rpc UploadFile(stream UploadChunk) returns (UploadSummary);

  // 3. Bidirectional Streaming: kirim & terima simultan dua arah!
  rpc LiveChat(stream ChatMessage) returns (stream ChatMessage);
}
```

## 2. Mode 1: Server Streaming RPC (Live Feed / Export Data Besar)

Server cukup memanggil `stream.Send(...)` berulang kali dan wajib mengecek `stream.Context().Done()` agar berhenti seketika saat client memutus koneksi:

```go
func (s *StreamServer) StreamUpdates(req *todov1.ListTodosRequest, stream todov1.StreamService_StreamUpdatesServer) error {
	ctx := stream.Context()
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	for i := 1; i <= 5; i++ {
		select {
		case <-ctx.Done():
			// Client disconnect / timeout -> berhenti segera!
			return status.FromContextError(ctx.Err()).Err()
		case <-ticker.C:
			todo := &todov1.Todo{
				Id:        fmt.Sprintf("live-%d", i),
				Title:     fmt.Sprintf("Live Event #%d", i),
				CreatedAt: timestamppb.Now(),
			}
			if err := stream.Send(todo); err != nil {
				return err
			}
		}
	}
	return nil
}
```

## 3. Mode 2: Client Streaming RPC (Upload File Besar Hemat RAM!)

Di gRPC, batas default 1 pesan Unary adalah **4 MB**. Untuk mengunggah file 200 MB tanpa menaikkan batas memori atau membuat server OOM, pecah file menjadi **chunk 64 KB** dan baca secara streaming sampai `io.EOF`!

```go
func (s *StreamServer) UploadFile(stream todov1.StreamService_UploadFileServer) error {
	var filename string
	var totalBytes int64
	var outFile *os.File
	defer func() {
		if outFile != nil {
			outFile.Close()
		}
	}()

	for {
		req, err := stream.Recv()
		if err == io.EOF {
			// Client selesai mengirim seluruh chunk -> kirim 1 ringkasan & tutup!
			return stream.SendAndClose(&todov1.UploadSummary{
				Filename:   filename,
				TotalBytes: totalBytes,
			})
		}
		if err != nil {
			return err
		}

		switch payload := req.Data.(type) {
		case *todov1.UploadChunk_Filename:
			filename = filepath.Base(payload.Filename) // sanitasi path traversal!
			outFile, err = os.Create(filepath.Join("uploads", filename))
			if err != nil {
				return status.Errorf(codes.Internal, "gagal membuat file: %v", err)
			}
		case *todov1.UploadChunk_Chunk:
			if outFile == nil {
				return status.Error(codes.InvalidArgument, "filename harus dikirim pertama")
			}
			n, err := outFile.Write(payload.Chunk)
			if err != nil {
				return status.Errorf(codes.Internal, "gagal menulis chunk: %v", err)
			}
			totalBytes += int64(n)
		}
	}
}
```

Perhatikan pola `oneof data` di Protobuf + `filepath.Base()` (anti *Path Traversal* `../../etc/passwd`!): memori server hanya menampung **64 KB** per upload meskipun file berukuran ratusan megabyte!

## 4. Mode 3: Bidirectional Streaming RPC

Di Bidirectional Streaming, `stream.Recv()` dan `stream.Send()` berjalan independen (boleh dilakukan di 2 goroutine terpisah selama tetap 1 reader + 1 writer per stream!):

```go
func (s *StreamServer) LiveChat(stream todov1.StreamService_LiveChatServer) error {
	for {
		in, err := stream.Recv()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}

		reply := &todov1.ChatMessage{
			Sender: "ServerBot",
			Text:   fmt.Sprintf("Diterima dari %s: %s", in.GetSender(), in.GetText()),
		}
		if err := stream.Send(reply); err != nil {
			return err
		}
	}
}
```

## Referensi Dokumentasi Resmi

- [gRPC Go Basics Tutorial (Server, Client, & Bidirectional Streaming)](https://grpc.io/docs/languages/go/basics/)

## Challenge

### Challenge 1: Kenapa Kita Memakai `filepath.Base(payload.Filename)` pada `UploadFile`?

Apa celah keamanan fatal yang terjadi jika server langsung menulis ke `filepath.Join("uploads", payload.Filename)` tanpa `filepath.Base`?

<details>
<summary>Lihat solusi</summary>

Penyerang dapat mengirim `filename: "../../.ssh/authorized_keys"` atau `"../server.go"` (**Path Traversal Attack**) sehingga server menulis file di luar folder `uploads/`! `filepath.Base()` membuang seluruh komponen direktori dan hanya menyisakan nama file murni.

</details>

### Challenge 2: Apa Arti `err == io.EOF` Saat Memanggil `stream.Recv()`?

Apakah `io.EOF` pada `stream.Recv()` merupakan error jaringan yang harus di-log sebagai kegagalan?

<details>
<summary>Lihat solusi</summary>

**Bukan!** Di Go gRPC, `io.EOF` adalah **sinyal normal dan bersih** bahwa lawan bicara sudah selesai mengirim seluruh pesan (`CloseSend()`) dan menutup arah kirim stream-nya. Pada Client Streaming, saat `io.EOF` diterima server langsung memanggil `stream.SendAndClose(...)`.

</details>

## Ringkasan

- **Server Streaming** cocok untuk live feed/export (selalu cek `ctx.Done()`).
- **Client Streaming + `oneof` + chunk 64 KB** memungkinkan upload file ratusan MB dengan konsumsi RAM konstan `O(1)`.
- **Bidirectional Streaming** menghadirkan komunikasi penuh 2 arah di atas 1 HTTP/2 stream (dan ingat `io.EOF` adalah tanda selesai normal!).

Lanjut ke [Middleware gRPC: Unary & Stream Interceptors (Logging, Recovery, Auth JWT via Metadata), & Keamanan mTLS](/blog/grpc-go-05-interceptors-metadata-auth-tls).
