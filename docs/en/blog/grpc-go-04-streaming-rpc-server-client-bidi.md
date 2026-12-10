---
title: "Mastering All 3 gRPC Streaming Modes in Go: Server Streaming, Client Streaming (File Upload), & Bidirectional Streaming"
---

# Mastering All 3 gRPC Streaming Modes in Go: Server Streaming, Client Streaming (File Upload), & Bidirectional Streaming

This is where gRPC leaves traditional REST behind! Built natively on HTTP/2, gRPC supports **Server Streaming**, **Client Streaming** (constant-RAM large file uploads!), and **Bidirectional Streaming** with first-class Go APIs.

## 1. `.proto` Definitions for All 3 Streaming Modes

Add these to `proto/todo/v1/todo.proto`:

```protobuf
message UploadChunk {
  oneof data {
    string filename = 1; // sent in first chunk
    bytes chunk = 2;     // 64 KB binary chunks in subsequent frames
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
  // 1. Server Streaming: server pushes multiple live events
  rpc StreamUpdates(ListTodosRequest) returns (stream Todo);

  // 2. Client Streaming: client uploads large files in 64 KB chunks
  rpc UploadFile(stream UploadChunk) returns (UploadSummary);

  // 3. Bidirectional Streaming: simultaneous two-way streams!
  rpc LiveChat(stream ChatMessage) returns (stream ChatMessage);
}
```

## 2. Mode 1: Server Streaming RPC (Live Feeds & Large Exports)

Call `stream.Send(...)` repeatedly and always listen on `stream.Context().Done()` so the server stops immediately if the client disconnects:

```go
func (s *StreamServer) StreamUpdates(req *todov1.ListTodosRequest, stream todov1.StreamService_StreamUpdatesServer) error {
	ctx := stream.Context()
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	for i := 1; i <= 5; i++ {
		select {
		case <-ctx.Done():
			// Client disconnected or deadline hit -> exit immediately!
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

## 3. Mode 2: Client Streaming RPC (Constant-RAM Large File Upload!)

gRPC caps default Unary messages at **4 MB**. To upload a 200 MB file without blowing up RAM, stream **64 KB chunks** until `io.EOF`!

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
			// Client finished streaming all chunks -> reply once & close!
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
			filename = filepath.Base(payload.Filename) // prevent path traversal!
			outFile, err = os.Create(filepath.Join("uploads", filename))
			if err != nil {
				return status.Errorf(codes.Internal, "failed creating file: %v", err)
			}
		case *todov1.UploadChunk_Chunk:
			if outFile == nil {
				return status.Error(codes.InvalidArgument, "filename must be sent first")
			}
			n, err := outFile.Write(payload.Chunk)
			if err != nil {
				return status.Errorf(codes.Internal, "failed writing chunk: %v", err)
			}
			totalBytes += int64(n)
		}
	}
}
```

Pairing Protobuf `oneof` with `filepath.Base()` (anti *Path Traversal*) holds only **64 KB** in memory even for multi-hundred-megabyte uploads!

## 4. Mode 3: Bidirectional Streaming RPC

In Bidirectional Streaming, `stream.Recv()` and `stream.Send()` operate independently (even across two goroutines, keeping at most 1 reader and 1 writer per stream!):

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
			Text:   fmt.Sprintf("Received from %s: %s", in.GetSender(), in.GetText()),
		}
		if err := stream.Send(reply); err != nil {
			return err
		}
	}
}
```

## Official Documentation References

- [gRPC Go Basics Tutorial (Server, Client, & Bidirectional Streaming)](https://grpc.io/docs/languages/go/basics/)

## Challenges

### Challenge 1: Why Use `filepath.Base(payload.Filename)` in `UploadFile`?

What critical vulnerability appears if we pass `payload.Filename` straight into `filepath.Join("uploads", payload.Filename)`?

<details>
<summary>Show solution</summary>

An attacker can send `filename: "../../.ssh/authorized_keys"` or `"../server.go"` (**Path Traversal Attack**) to overwrite arbitrary files outside `uploads/`! `filepath.Base()` strips all directory segments, keeping only the plain filename.

</details>

### Challenge 2: What Does `err == io.EOF` Mean When Calling `stream.Recv()`?

Should `io.EOF` from `stream.Recv()` be logged as an unexpected network failure?

<details>
<summary>Show solution</summary>

**No!** In Go gRPC, `io.EOF` is the **normal clean signal** that the peer finished sending (`CloseSend()`) and closed its write side. In Client Streaming, receiving `io.EOF` is your cue to call `stream.SendAndClose(...)`.

</details>

## Summary

- **Server Streaming** excels at live feeds and exports (always check `ctx.Done()`).
- **Client Streaming + `oneof` + 64 KB chunks** handles huge file uploads in constant `O(1)` memory.
- **Bidirectional Streaming** provides full two-way communication over one HTTP/2 stream (treating `io.EOF` as clean completion).

Next: [gRPC Middleware: Unary & Stream Interceptors (Logging, Recovery, JWT Metadata Auth), & mTLS Security](/en/blog/grpc-go-05-interceptors-metadata-auth-tls).
