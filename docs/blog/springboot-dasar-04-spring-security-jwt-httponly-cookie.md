---
title: "Spring Security 6 (SecurityFilterChain), Password BCrypt, JWT (HttpOnly Cookie & Bearer), & @PreAuthorize RBAC"
---

# Spring Security 6 (`SecurityFilterChain`), Password `BCrypt`, JWT (`HttpOnly` Cookie & Bearer), & `@PreAuthorize` RBAC

Salah satu topik yang paling sering membuat pemula Spring Boot pusing adalah **Spring Security 6**, karena banyak tutorial lama di Google masih memakai `WebSecurityConfigurerAdapter` yang sudah **dihapus total di Spring Boot 3**! Di bagian ini kita akan membangun autentikasi **Spring Security 6 modern (Lambda DSL)** lengkap dengan `BCryptPasswordEncoder`, **JWT dalam `HttpOnly` Cookie** (plus dukungan `Authorization: Bearer` untuk mobile/service), serta proteksi role **`@PreAuthorize`**.

## 1. Tambah Dependensi Spring Security & JJWT

Tambahkan di `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
<dependency>
    <groupId>io.jsonwebtoken</groupId>
    <artifactId>jjwt-api</artifactId>
    <version>0.12.6</version>
</dependency>
<dependency>
    <groupId>io.jsonwebtoken</groupId>
    <artifactId>jjwt-impl</artifactId>
    <version>0.12.6</version>
    <scope>runtime</scope>
</dependency>
<dependency>
    <groupId>io.jsonwebtoken</groupId>
    <artifactId>jjwt-jackson</artifactId>
    <version>0.12.6</version>
    <scope>runtime</scope>
</dependency>
```

## 2. Alur Filter Chain di Spring Security 6

```mermaid
flowchart LR
    REQ["HTTP Request (Cookie / Bearer JWT)"] --> CORS["CorsFilter"]
    CORS --> JWTF["JwtAuthFilter (OncePerRequestFilter)"]
    JWTF -->|"Set SecurityContextHolder"| AUTHZ["AuthorizationFilter (@PreAuthorize / requestMatchers)"]
    AUTHZ --> CTRL["@RestController"]
```

## 3. Step 1: Service Pembuat & Verifikasi JWT (`security/JwtService.java`)

```java
package com.tegarpenemuan.taskapi.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey key;
    private final long accessTtlSeconds;

    public JwtService(
        @Value("${app.jwt.secret}") String secret,
        @Value("${app.jwt.access-ttl-seconds:900}") long accessTtlSeconds
    ) {
        if (secret.length() < 32) {
            throw new IllegalArgumentException("app.jwt.secret minimal 32 karakter!");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.accessTtlSeconds = accessTtlSeconds;
    }

    public String generateAccessToken(String userId, String email, String role) {
        Instant now = Instant.now();
        return Jwts.builder()
            .subject(userId)
            .claim("email", email)
            .claim("role", role)
            .issuer("taskapi")
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plusSeconds(accessTtlSeconds)))
            .signWith(key, Jwts.SIG.HS256)
            .compact();
    }

    public Claims verify(String token) {
        return Jwts.parser()
            .verifyWith(key)
            .requireIssuer("taskapi")
            .build()
            .parseSignedClaims(token)
            .getPayload();
    }
}
```

## 4. Step 2: Filter JWT Membaca `HttpOnly` Cookie & Bearer Header

Untuk aplikasi web SPA (React/Vue), **simpan JWT di `HttpOnly; Secure; SameSite=Lax` Cookie** (JANGAN di `localStorage` agar aman dari pencurian XSS!). Filter kita membaca cookie `access_token` terlebih dahulu, lalu fallback ke header `Authorization: Bearer` untuk client mobile atau service-to-service:

```java
package com.tegarpenemuan.taskapi.security;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;

    public JwtAuthFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest req,
        HttpServletResponse res,
        FilterChain chain
    ) throws ServletException, IOException {
        String token = extractToken(req);

        if (token != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            try {
                Claims claims = jwtService.verify(token);
                String role = claims.get("role", String.class);
                var authority = new SimpleGrantedAuthority("ROLE_" + role.toUpperCase());

                var auth = new UsernamePasswordAuthenticationToken(
                    claims.getSubject(), null, List.of(authority)
                );
                SecurityContextHolder.getContext().setAuthentication(auth);
            } catch (Exception ignored) {
                // Token tidak valid/kedaluwarsa -> biarkan SecurityContext kosong (nanti ditolak 401)
                SecurityContextHolder.clearContext();
            }
        }

        chain.doFilter(req, res);
    }

    private String extractToken(HttpServletRequest req) {
        if (req.getCookies() != null) {
            for (Cookie c : req.getCookies()) {
                if ("access_token".equals(c.getName()) && !c.getValue().isBlank()) {
                    return c.getValue();
                }
            }
        }
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            return header.substring(7).trim();
        }
        return null;
    }
}
```

## 5. Step 3: Konfigurasi `SecurityFilterChain` Modern + `BCrypt` + CORS

Buat `security/SecurityConfig.java`:

```java
package com.tegarpenemuan.taskapi.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableMethodSecurity // Mengaktifkan @PreAuthorize di Controller/Service!
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf.disable()) // Untuk API stateless; pastikan SameSite=Lax/CSRF token jika cross-site
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/v1/auth/**", "/actuator/health/**").permitAll()
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        // WAJIB origin spesifik (BUKAN "*") saat allowCredentials = true!
        cfg.setAllowedOrigins(List.of("http://localhost:5173"));
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("Content-Type", "Authorization"));
        cfg.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cfg);
        return source;
    }
}
```

## 6. Step 4: Set `HttpOnly` Cookie Saat Login & Proteksi `@PreAuthorize`

Di `AuthController`, kirim JWT lewat `ResponseCookie` agar mendukung atribut `SameSite=Lax`:

```java
ResponseCookie cookie = ResponseCookie.from("access_token", accessJwt)
    .httpOnly(true)
    .secure(isProd) // true di HTTPS production
    .sameSite("Lax")
    .path("/")
    .maxAge(Duration.ofMinutes(15))
    .build();

return ResponseEntity.ok()
    .header(HttpHeaders.SET_COOKIE, cookie.toString())
    .body(Map.of("message", "login berhasil"));
```

Dan di endpoint khusus Admin, cukup tambahkan 1 baris anotasi `@PreAuthorize`:

```java
@GetMapping("/api/v1/admin/summary")
@PreAuthorize("hasRole('ADMIN')")
public Map<String, Object> adminSummary() {
    return Map.of("status", "ok");
}
```

## 7. Referensi Dokumentasi Resmi

- [Spring Security 6 Official Reference](https://docs.spring.io/spring-security/reference/index.html)
- [Spring Security - Method Security (`@PreAuthorize`)](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html)
- [JJWT (Java JWT) Official Repository](https://github.com/jwtk/jjwt)

---

## Tantangan Mini

### Tantangan 1: Kenapa Harus Ada Prefix `ROLE_` di `SimpleGrantedAuthority`?
Di `JwtAuthFilter`, kita menulis `new SimpleGrantedAuthority("ROLE_" + role.toUpperCase())`, padahal di `@PreAuthorize` kita menulis `hasRole('ADMIN')` (tanpa `ROLE_`). Mengapa demikian?

<details>
<summary>Lihat solusi</summary>

Secara konvensi bawaan Spring Security, ekspresi `hasRole('ADMIN')` secara otomatis menambahkan prefix `"ROLE_"` di belakang layar sehingga mencocokkan `"ROLE_ADMIN"`. Jika kamu tidak menambahkan prefix `"ROLE_"` pada `GrantedAuthority`, maka `hasRole('ADMIN')` akan gagal dengan `403 Forbidden` (kecuali kamu menggunakan `hasAuthority('ADMIN')`).

</details>

### Tantangan 2: Endpoint Actuator yang Boleh Publik vs Rahasia
Di `SecurityConfig`, kita hanya membuka `.requestMatchers("/actuator/health/**").permitAll()`, bukan `/actuator/**`. Kenapa membuka `/actuator/**` ke publik sangat berbahaya di produksi?

<details>
<summary>Lihat solusi</summary>

Endpoint Actuator lainnya seperti `/actuator/env`, `/actuator/heapdump`, `/actuator/beans`, dan `/actuator/mappings` bisa membocorkan environment variables, struktur internal API, hingga isi memori JVM (termasuk secret/token di heapdump!). Di Kubernetes, hanya `/actuator/health/liveness` dan `/actuator/health/readiness` yang perlu dibuka untuk probes, sedangkan `/actuator/prometheus` dibatasi ke jaringan internal cluster.

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Spring Data JPA, PostgreSQL, Flyway, & Solusi N+1 Query](/blog/springboot-dasar-03-spring-data-jpa-postgresql-flyway) | **Bagian berikutnya:** [Bagian 5 - Skala Enterprise Bank & Fintech: Caching Redis (`@Cacheable`) & Event-Driven Microservice dengan Apache Kafka (`@KafkaListener` + DLT)](/blog/springboot-dasar-05-redis-cache-kafka-event-driven)
