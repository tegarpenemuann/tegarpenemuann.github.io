---
title: "Setup Proyek Go Clean Architecture (Gin + GORM) & Bootstrap OpenTelemetry SDK (Traces, Metrics, Logs)"
---

# Setup Proyek Go Clean Architecture (Gin + GORM) & Bootstrap OpenTelemetry SDK (Traces, Metrics, Logs)

Sekarang seluruh observability stack kita sudah menyala di Docker Compose! Di bagian ini kita merancang **struktur Go Clean Architecture** yang bersih, lalu menulis satu paket terpusat **`internal/observability`** yang menginisialisasi ketiga provider OpenTelemetry (`TracerProvider`, `MeterProvider`, dan `LoggerProvider`) sekaligus lengkap dengan **Graceful Shutdown**!

## 1. Step 1: Buat Struktur Folder Go Clean Architecture

Di Clean Architecture, layer bisnis (`domain`, `usecase`) tidak boleh tercemar framework HTTP (`gin`) maupun detail driver database (`gorm`), tetapi **boleh** menerima `context.Context` untuk mengalirkan trace dan memakai API `otel` yang ringan & vendor-agnostic.

Jalankan perintah ini dari dalam folder `go-otel-clean-api/` untuk membuat seluruh folder aplikasi Go sekaligus:

```bash
# macOS / Linux / Git Bash
mkdir -p cmd/api internal/{config,observability,domain,repository,usecase,delivery/http}
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force -Path `
  cmd\api, internal\config, internal\observability, `
  internal\domain, internal\repository, internal\usecase, internal\delivery\http
```

Peta lengkap file yang akan kita bangun bertahap dari Bagian 3 sampai Bagian 7:

```text
go-otel-clean-api/
├── cmd/api/
│   └── main.go                     # Dependency injection & graceful shutdown
├── internal/
│   ├── config/
│   │   └── config.go               # Viper config dengan nested struct tervalidasi
│   ├── observability/
│   │   ├── telemetry.go            # Init TracerProvider, MeterProvider, LoggerProvider
│   │   ├── logger.go               # Multi-handler slog (JSON console + OTel Loki)
│   │   └── metrics.go              # Custom RED & business metrics
│   ├── domain/
│   │   └── order.go                # Entity & interface Repository / Usecase
│   ├── repository/
│   │   └── order_postgres.go       # Implementasi GORM + db.WithContext(ctx)
│   ├── usecase/
│   │   └── order_usecase.go        # Logika bisnis + custom Span + Metrics + slog
│   └── delivery/http/
│       ├── router.go               # Gin router + otelgin + custom HTTP metrics middleware
│       └── order_handler.go        # HTTP handler (ekstrak c.Request.Context())
├── config.yaml                     # Konfigurasi default lokal (bisa di-override env var)
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

## 2. Inisialisasi Modul Go & Instalasi Dependensi Resmi

Jalankan di root folder `go-otel-clean-api/`:

```bash
go mod init github.com/username/go-otel-clean-api

# Framework HTTP, ORM PostgreSQL, & Config (Viper)
go get github.com/gin-gonic/gin
go get gorm.io/gorm gorm.io/driver/postgres
go get github.com/spf13/viper
go get github.com/google/uuid

# OpenTelemetry Core API & SDK (Traces, Metrics, Logs)
go get go.opentelemetry.io/otel
go get go.opentelemetry.io/otel/sdk
go get go.opentelemetry.io/otel/sdk/metric
go get go.opentelemetry.io/otel/sdk/log
go get go.opentelemetry.io/otel/log/global

# OTLP gRPC Exporters (3 Sinyal!)
go get go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc
go get go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetricgrpc
go get go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc

# Auto-Instrumentation & Bridges (Gin, GORM, slog, HTTP Client, Runtime)
go get go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin
go get gorm.io/plugin/opentelemetry/tracing
go get go.opentelemetry.io/contrib/bridges/otelslog
go get go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp
go get go.opentelemetry.io/contrib/instrumentation/runtime
```

## 3. Konfigurasi Aplikasi dengan Viper & Nested Struct (`internal/config/config.go`)

Agar konfigurasi tetap rapi, *type-safe*, mudah dibaca, dan mendukung **prioritas 3 lapis** (*Default -> `config.yaml` -> Environment Variables Docker/K8s*), kita memakai **[Viper](https://github.com/spf13/viper)** dengan **nested struct** per domain (`App`, `Database`, `Otel`, `Payment`) plus method `DSN()` dan `Validate()`:

Buat file opsional `config.yaml` di root proyek:

```yaml
app:
  port: "8080"
  env: "local"
  read_header_timeout: "5s"

database:
  host: "localhost"
  port: 5432
  user: "app"
  password: "secret"
  name: "orders_db"
  ssl_mode: "disable"
  timezone: "Asia/Jakarta"

otel:
  service_name: "order-api"
  service_version: "1.0.0"
  endpoint: "localhost:4317"
  insecure: true
  batch_timeout: "2s"
  metric_interval: "5s"

payment:
  api_url: "http://localhost:8080/internal/mock-payment"
  timeout: "5s"
```

Lalu tulis `internal/config/config.go`:

```go
package config

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/spf13/viper"
)

type Config struct {
	App      AppConfig      `mapstructure:"app"`
	Database DatabaseConfig `mapstructure:"database"`
	Otel     OtelConfig     `mapstructure:"otel"`
	Payment  PaymentConfig  `mapstructure:"payment"`
}

type AppConfig struct {
	Port              string        `mapstructure:"port"`
	Env               string        `mapstructure:"env"`
	ReadHeaderTimeout time.Duration `mapstructure:"read_header_timeout"`
}

type DatabaseConfig struct {
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	User     string `mapstructure:"user"`
	Password string `mapstructure:"password"`
	Name     string `mapstructure:"name"`
	SSLMode  string `mapstructure:"ssl_mode"`
	TimeZone string `mapstructure:"timezone"`
}

// DSN menyusun connection string PostgreSQL dari field struct DatabaseConfig.
func (d DatabaseConfig) DSN() string {
	return fmt.Sprintf(
		"host=%s user=%s password=%s dbname=%s port=%d sslmode=%s TimeZone=%s",
		d.Host, d.User, d.Password, d.Name, d.Port, d.SSLMode, d.TimeZone,
	)
}

type OtelConfig struct {
	ServiceName    string        `mapstructure:"service_name"`
	ServiceVersion string        `mapstructure:"service_version"`
	Endpoint       string        `mapstructure:"endpoint"`
	Insecure       bool          `mapstructure:"insecure"`
	BatchTimeout   time.Duration `mapstructure:"batch_timeout"`
	MetricInterval time.Duration `mapstructure:"metric_interval"`
}

type PaymentConfig struct {
	APIURL  string        `mapstructure:"api_url"`
	Timeout time.Duration `mapstructure:"timeout"`
}

func Load() (*Config, error) {
	v := viper.New()
	v.SetConfigName("config")
	v.SetConfigType("yaml")
	v.AddConfigPath(".")
	v.AddConfigPath("./config")

	// SetDefault wajib didaftarkan agar v.Unmarshal() otomatis membaca override
	// dari Environment Variables (misal OTEL_ENDPOINT, DATABASE_HOST) meski tanpa config.yaml!
	setDefaults(v)

	// Ubah titik nested struct ("database.host") menjadi underscore ("DATABASE_HOST")
	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()

	if err := v.ReadInConfig(); err != nil {
		var notFound viper.ConfigFileNotFoundError
		if !errors.As(err, &notFound) {
			return nil, fmt.Errorf("read config file: %w", err)
		}
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return nil, fmt.Errorf("unmarshal config: %w", err)
	}

	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return &cfg, nil
}

func setDefaults(v *viper.Viper) {
	v.SetDefault("app.port", "8080")
	v.SetDefault("app.env", "local")
	v.SetDefault("app.read_header_timeout", 5*time.Second)

	v.SetDefault("database.host", "localhost")
	v.SetDefault("database.port", 5432)
	v.SetDefault("database.user", "app")
	v.SetDefault("database.password", "secret")
	v.SetDefault("database.name", "orders_db")
	v.SetDefault("database.ssl_mode", "disable")
	v.SetDefault("database.timezone", "Asia/Jakarta")

	v.SetDefault("otel.service_name", "order-api")
	v.SetDefault("otel.service_version", "1.0.0")
	v.SetDefault("otel.endpoint", "localhost:4317")
	v.SetDefault("otel.insecure", true)
	v.SetDefault("otel.batch_timeout", 2*time.Second)
	v.SetDefault("otel.metric_interval", 5*time.Second)

	v.SetDefault("payment.api_url", "http://localhost:8080/internal/mock-payment")
	v.SetDefault("payment.timeout", 5*time.Second)
}

func (c *Config) Validate() error {
	if c.App.Port == "" {
		return errors.New("config: app.port tidak boleh kosong")
	}
	if c.Database.Host == "" || c.Database.Name == "" {
		return errors.New("config: database.host dan database.name wajib diisi")
	}
	if c.Otel.ServiceName == "" || c.Otel.Endpoint == "" {
		return errors.New("config: otel.service_name dan otel.endpoint wajib diisi")
	}
	return nil
}
```

## 4. Bootstrap 3 Sinyal OpenTelemetry (`internal/observability/telemetry.go`)

Perhatikan **4 hal penting** di kode bootstrap produksi berikut:
1. **Satu `resource.Resource` bersama** agar Traces, Metrics, dan Logs memiliki `service.name`, `service.version`, dan `deployment.environment` yang 100% seragam.
2. **`otel.SetTextMapPropagator`**: wajib mendaftarkan `propagation.TraceContext{}` dan `propagation.Baggage{}` supaya header `traceparent` bekerja lintas service!
3. **`runtime.Start()`**: otomatis mengirim metrik GC, heap memory, dan jumlah goroutine Go ke Prometheus/Grafana!
4. **Satu fungsi `Shutdown(ctx)`**: mem-flush semua buffer batch yang masih antre di memori sebelum kontainer Docker berhenti (`SIGTERM`).

```go
package observability

import (
	"context"
	"errors"

	"github.com/username/go-otel-clean-api/internal/config"
	"go.opentelemetry.io/contrib/instrumentation/runtime"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc"
	"go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetricgrpc"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc"
	"go.opentelemetry.io/otel/log/global"
	"go.opentelemetry.io/otel/propagation"
	sdklog "go.opentelemetry.io/otel/sdk/log"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
)

type Telemetry struct {
	TracerProvider *sdktrace.TracerProvider
	MeterProvider  *sdkmetric.MeterProvider
	LoggerProvider *sdklog.LoggerProvider
	shutdownFuncs  []func(context.Context) error
}

func InitTelemetry(ctx context.Context, cfg config.OtelConfig, env string) (*Telemetry, error) {
	t := &Telemetry{}

	res, err := resource.Merge(
		resource.Default(),
		resource.NewWithAttributes(
			semconv.SchemaURL,
			semconv.ServiceName(cfg.ServiceName),
			semconv.ServiceVersion(cfg.ServiceVersion),
			attribute.String("deployment.environment", env),
		),
	)
	if err != nil {
		return nil, err
	}

	// 1. Wajib set Propagator W3C agar trace menyambung antar microservice!
	otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(
		propagation.TraceContext{},
		propagation.Baggage{},
	))

	// 2. TRACES -> OTLP gRPC Exporter + BatchSpanProcessor
	traceOpts := []otlptracegrpc.Option{otlptracegrpc.WithEndpoint(cfg.Endpoint)}
	if cfg.Insecure {
		traceOpts = append(traceOpts, otlptracegrpc.WithInsecure())
	}
	traceExp, err := otlptracegrpc.New(ctx, traceOpts...)
	if err != nil {
		return nil, err
	}
	tp := sdktrace.NewTracerProvider(
		sdktrace.WithResource(res),
		sdktrace.WithBatcher(traceExp, sdktrace.WithBatchTimeout(cfg.BatchTimeout)),
		sdktrace.WithSampler(sdktrace.AlwaysSample()), // Di Bagian 8 kita bahas sampling produksi!
	)
	otel.SetTracerProvider(tp)
	t.TracerProvider = tp
	t.shutdownFuncs = append(t.shutdownFuncs, tp.Shutdown)

	// 3. METRICS -> OTLP gRPC Exporter + PeriodicReader
	metricOpts := []otlpmetricgrpc.Option{otlpmetricgrpc.WithEndpoint(cfg.Endpoint)}
	if cfg.Insecure {
		metricOpts = append(metricOpts, otlpmetricgrpc.WithInsecure())
	}
	metricExp, err := otlpmetricgrpc.New(ctx, metricOpts...)
	if err != nil {
		return nil, err
	}
	mp := sdkmetric.NewMeterProvider(
		sdkmetric.WithResource(res),
		sdkmetric.WithReader(sdkmetric.NewPeriodicReader(metricExp, sdkmetric.WithInterval(cfg.MetricInterval))),
	)
	otel.SetMeterProvider(mp)
	t.MeterProvider = mp
	t.shutdownFuncs = append(t.shutdownFuncs, mp.Shutdown)

	// Aktifkan metrik runtime Go otomatis (goroutines, GC, memory)
	if err := runtime.Start(runtime.WithMinimumReadMemStatsInterval(cfg.MetricInterval)); err != nil {
		return nil, err
	}

	// 4. LOGS -> OTLP gRPC Exporter + BatchProcessor -> Loki via Collector
	logOpts := []otlploggrpc.Option{otlploggrpc.WithEndpoint(cfg.Endpoint)}
	if cfg.Insecure {
		logOpts = append(logOpts, otlploggrpc.WithInsecure())
	}
	logExp, err := otlploggrpc.New(ctx, logOpts...)
	if err != nil {
		return nil, err
	}
	lp := sdklog.NewLoggerProvider(
		sdklog.WithResource(res),
		sdklog.WithProcessor(sdklog.NewBatchProcessor(logExp)),
	)
	global.SetLoggerProvider(lp)
	t.LoggerProvider = lp
	t.shutdownFuncs = append(t.shutdownFuncs, lp.Shutdown)

	return t, nil
}

// Shutdown mem-flush seluruh buffer span, metrik, dan log sebelum aplikasi mati.
func (t *Telemetry) Shutdown(ctx context.Context) error {
	var errs error
	for _, fn := range t.shutdownFuncs {
		errs = errors.Join(errs, fn(ctx))
	}
	return errs
}
```

## 5. Step 5: Verifikasi Kompilasi Awal

Sebelum lanjut ke Bagian 4, pastikan package `config` dan `observability` sudah bersih dari error sintaks maupun import:

```bash
go mod tidy
go build ./internal/config ./internal/observability
```

Jika perintah selesai tanpa output error, fondasi konfigurasi Viper & OpenTelemetry SDK kamu sudah 100% siap dipakai!

## 6. Referensi Dokumentasi Resmi

- [OpenTelemetry Go - Manual Instrumentation & Setup](https://opentelemetry.io/docs/languages/go/instrumentation/)
- [OpenTelemetry Go - OTLP Exporters Reference](https://opentelemetry.io/docs/languages/go/exporters/)
- [OpenTelemetry Semantic Conventions (`semconv`)](https://opentelemetry.io/docs/specs/semconv/)

---

## Tantangan Mini

### Tantangan 1: Kenapa `Shutdown(ctx)` Wajib Dipanggil Saat Aplikasi Berhenti?
Apa yang terjadi pada trace error terakhir saat pod Kubernetes atau kontainer Docker menerima sinyal `SIGTERM`, jika kamu tidak memanggil `telemetry.Shutdown(shutdownCtx)`?

<details>
<summary>Lihat solusi</summary>

`BatchSpanProcessor`, `PeriodicReader`, dan `BatchProcessor` menahan data di memori beberapa detik sebelum mengirimkannya dalam satu batch agar efisien. Jika proses Go langsung keluar tanpa memanggil `Shutdown(ctx)`, seluruh span, metrik, dan log error terakhir yang masih berada di buffer memori akan **hilang permanen** sebelum sempat sampai ke OTel Collector!

</details>

### Tantangan 2: Kapan Harus Memakai `otel.SetTextMapPropagator`?
Jika kamu lupa memanggil `otel.SetTextMapPropagator(...)` di `InitTelemetry`, apakah trace di dalam 1 service Go tetap jalan, dan apa yang rusak saat ada 2 microservice?

<details>
<summary>Lihat solusi</summary>

Trace internal di dalam 1 service (Gin -> Usecase -> GORM) tetap menyambung karena mengalir lewat `context.Context` di memori yang sama. Namun saat Service A memanggil Service B lewat HTTP/gRPC, header `traceparent` **tidak diekstrak/disuntikkan** (default propagator OTel adalah no-op!), sehingga Service A dan Service B terpecah menjadi dua trace yang tidak saling terhubung di Jaeger!

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Setup Observability Stack di Docker Compose](/blog/otel-go-02-docker-compose-collector-jaeger-prometheus-loki-grafana) | **Bagian berikutnya:** [Bagian 4 - Distributed Tracing di Gin & GORM: Auto-Instrumentation, Custom Span Usecase, & Jaeger UI](/blog/otel-go-04-distributed-tracing-gin-gorm-custom-span)
