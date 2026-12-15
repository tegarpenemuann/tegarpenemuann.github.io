---
title: "Go Clean Architecture Setup (Gin + GORM) & Bootstrapping the OpenTelemetry SDK (Traces, Metrics, Logs)"
---

# Go Clean Architecture Setup (Gin + GORM) & Bootstrapping the OpenTelemetry SDK (Traces, Metrics, Logs)

With our observability stack running in Docker Compose, let us design a clean **Go Clean Architecture** layout and build one centralized **`internal/observability`** package that bootstraps all three OpenTelemetry providers (`TracerProvider`, `MeterProvider`, and `LoggerProvider`) with safe **Graceful Shutdown**!

## 1. Step 1: Create the Go Clean Architecture Folder Structure

In Clean Architecture, your business layers (`domain`, `usecase`) stay decoupled from HTTP frameworks (`gin`) and database drivers (`gorm`), while accepting `context.Context` to propagate traces and calling the lightweight, vendor-agnostic `otel` API.

Run this command from inside `go-otel-clean-api/` to scaffold every Go application package at once:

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

Here is the complete file map we will build step by step from Part 3 through Part 7:

```text
go-otel-clean-api/
├── cmd/api/
│   └── main.go                     # Dependency injection & graceful shutdown
├── internal/
│   ├── config/
│   │   └── config.go               # Viper config with validated nested structs
│   ├── observability/
│   │   ├── telemetry.go            # Init TracerProvider, MeterProvider, LoggerProvider
│   │   ├── logger.go               # Multi-handler slog (JSON console + OTel Loki)
│   │   └── metrics.go              # Custom RED & business metrics
│   ├── domain/
│   │   └── order.go                # Entity & Repository / Usecase interfaces
│   ├── repository/
│   │   └── order_postgres.go       # GORM implementation + db.WithContext(ctx)
│   ├── usecase/
│   │   └── order_usecase.go        # Business logic + custom Spans + Metrics + slog
│   └── delivery/http/
│       ├── router.go               # Gin router + otelgin + HTTP RED metrics middleware
│       └── order_handler.go        # HTTP handlers (extract c.Request.Context())
├── config.yaml                     # Local defaults (overridable by env vars)
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

## 2. Initialize Go Module & Install Official Dependencies

Run from the root of `go-otel-clean-api/`:

```bash
go mod init github.com/username/go-otel-clean-api

# HTTP Framework, PostgreSQL ORM, & Config (Viper)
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

# OTLP gRPC Exporters (All 3 Signals!)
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

## 3. Application Configuration with Viper & Nested Structs (`internal/config/config.go`)

To keep configuration clean, *type-safe*, readable, and 12-Factor compliant (**Defaults -> `config.yaml` -> Docker/K8s Environment Variables**), we use **[Viper](https://github.com/spf13/viper)** with domain-grouped **nested structs** (`App`, `Database`, `Otel`, `Payment`) plus `DSN()` and `Validate()` helpers:

Create an optional `config.yaml` at your project root:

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

Then write `internal/config/config.go`:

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

// DSN builds a PostgreSQL connection string from the typed DatabaseConfig fields.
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

	// Registering defaults is required so v.Unmarshal() picks up Environment Variable
	// overrides (e.g., OTEL_ENDPOINT, DATABASE_HOST) even when no config.yaml exists!
	setDefaults(v)

	// Map nested struct keys ("database.host") to env vars ("DATABASE_HOST")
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
		return errors.New("config: app.port is required")
	}
	if c.Database.Host == "" || c.Database.Name == "" {
		return errors.New("config: database.host and database.name are required")
	}
	if c.Otel.ServiceName == "" || c.Otel.Endpoint == "" {
		return errors.New("config: otel.service_name and otel.endpoint are required")
	}
	return nil
}
```

## 4. Bootstrapping All 3 OpenTelemetry Signals (`internal/observability/telemetry.go`)

Notice **4 production essentials** in this bootstrapper:
1. **One shared `resource.Resource`** so Traces, Metrics, and Logs carry identical `service.name`, `service.version`, and `deployment.environment`.
2. **`otel.SetTextMapPropagator`**: registers `propagation.TraceContext{}` and `propagation.Baggage{}` so `traceparent` headers propagate across services!
3. **`runtime.Start()`**: automatically exports Go GC, heap memory, and goroutine counts to Prometheus/Grafana!
4. **Unified `Shutdown(ctx)`**: flushes all queued spans, metrics, and logs before your container exits on `SIGTERM`.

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

	// 1. Register W3C Propagator so traces connect across microservices!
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
		sdktrace.WithSampler(sdktrace.AlwaysSample()), // Production sampling covered in Part 8!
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

	// Enable automatic Go runtime metrics (goroutines, GC, memory)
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

// Shutdown flushes all queued spans, metrics, and logs before process exit.
func (t *Telemetry) Shutdown(ctx context.Context) error {
	var errs error
	for _, fn := range t.shutdownFuncs {
		errs = errors.Join(errs, fn(ctx))
	}
	return errs
}
```

## 5. Step 5: Verify Early Compilation

Before moving to Part 4, confirm that your `config` and `observability` packages compile cleanly with zero missing imports:

```bash
go mod tidy
go build ./internal/config ./internal/observability
```

If both commands exit silently with status `0`, your Viper config & OpenTelemetry SDK foundation is ready!

## 6. Official References

- [OpenTelemetry Go - Manual Instrumentation & Setup](https://opentelemetry.io/docs/languages/go/instrumentation/)
- [OpenTelemetry Go - OTLP Exporters Reference](https://opentelemetry.io/docs/languages/go/exporters/)
- [OpenTelemetry Semantic Conventions (`semconv`)](https://opentelemetry.io/docs/specs/semconv/)

---

## Mini Challenges

### Challenge 1: Why Must `Shutdown(ctx)` Be Called on Process Exit?
What happens to the final error trace right when a Kubernetes pod or Docker container receives `SIGTERM` if you skip calling `telemetry.Shutdown(shutdownCtx)`?

<details>
<summary>Show solution</summary>

`BatchSpanProcessor`, `PeriodicReader`, and `BatchProcessor` buffer telemetry in memory for a few seconds before flushing in batches for efficiency. Exiting the Go process without calling `Shutdown(ctx)` **permanently drops** all buffered spans, metrics, and error logs before they ever reach the OTel Collector!

</details>

### Challenge 2: What Breaks If You Forget `otel.SetTextMapPropagator`?
If you omit `otel.SetTextMapPropagator(...)` inside `InitTelemetry`, do single-service traces still work, and what breaks when you have 2 microservices?

<details>
<summary>Show solution</summary>

Single-service traces (Gin -> Usecase -> GORM) still connect because they travel in memory via `context.Context`. However, when Service A calls Service B over HTTP/gRPC, the `traceparent` header is **neither injected nor extracted** (OTel's default propagator is a no-op!), splitting Service A and Service B into two disconnected traces in Jaeger!

</details>

---

**Previous part:** [Part 2 - Full Observability Stack in Docker Compose](/en/blog/otel-go-02-docker-compose-collector-jaeger-prometheus-loki-grafana) | **Next part:** [Part 4 - Distributed Tracing in Gin & GORM: Auto-Instrumentation, Custom Usecase Spans, & Jaeger UI](/en/blog/otel-go-04-distributed-tracing-gin-gorm-custom-span)
