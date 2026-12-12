---
title: "Spring Security 6 (SecurityFilterChain), BCrypt, JWT (HttpOnly Cookies & Bearer), & @PreAuthorize RBAC"
---

# Spring Security 6 (`SecurityFilterChain`), `BCrypt`, JWT (`HttpOnly` Cookies & Bearer), & `@PreAuthorize` RBAC

One topic that trips up almost every Spring Boot beginner is **Spring Security 6**, because older online tutorials still extend `WebSecurityConfigurerAdapter` which was **completely removed in Spring Boot 3**! In this part, we build modern **Spring Security 6 (Lambda DSL)** authentication with `BCryptPasswordEncoder`, **JWT inside `HttpOnly` Cookies** (plus `Authorization: Bearer` fallback for mobile/services), and **`@PreAuthorize` RBAC**.

## 1. Add Spring Security & JJWT Dependencies

Add to `pom.xml`:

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

## 2. How the Spring Security 6 Filter Chain Works

```mermaid
flowchart LR
    REQ["HTTP Request (Cookie / Bearer JWT)"] --> CORS["CorsFilter"]
    CORS --> JWTF["JwtAuthFilter (OncePerRequestFilter)"]
    JWTF -->|"Populates SecurityContextHolder"| AUTHZ["AuthorizationFilter (@PreAuthorize / requestMatchers)"]
    AUTHZ --> CTRL["@RestController"]
```

## 3. Step 1: JWT Signing & Verification Service (`security/JwtService.java`)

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
            throw new IllegalArgumentException("app.jwt.secret must be at least 32 characters");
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

## 4. Step 2: JWT Filter Supporting `HttpOnly` Cookies & Bearer Headers

For browser SPAs (React/Vue), **always store JWTs inside `HttpOnly; Secure; SameSite=Lax` Cookies** (NEVER `localStorage`, which is vulnerable to XSS!). Our filter checks the `access_token` cookie first and falls back to `Authorization: Bearer` for mobile/CLI/M2M clients:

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
                // Invalid or expired token -> leave SecurityContext empty (rejected with 401 downstream)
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

## 5. Step 3: Modern `SecurityFilterChain`, `BCrypt`, & CORS (`security/SecurityConfig.java`)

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
@EnableMethodSecurity // Enables @PreAuthorize on Controllers and Services!
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf.disable())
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
        // MUST be an explicit origin (NEVER "*") when allowCredentials = true!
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

## 6. Step 4: Setting `HttpOnly` Cookies on Login & `@PreAuthorize`

In `AuthController`, emit the JWT via Spring's `ResponseCookie` (which cleanly supports `SameSite`):

```java
ResponseCookie cookie = ResponseCookie.from("access_token", accessJwt)
    .httpOnly(true)
    .secure(isProd) // true in HTTPS production
    .sameSite("Lax")
    .path("/")
    .maxAge(Duration.ofMinutes(15))
    .build();

return ResponseEntity.ok()
    .header(HttpHeaders.SET_COOKIE, cookie.toString())
    .body(Map.of("message", "login successful"));
```

And protect Admin endpoints with a single annotation:

```java
@GetMapping("/api/v1/admin/summary")
@PreAuthorize("hasRole('ADMIN')")
public Map<String, Object> adminSummary() {
    return Map.of("status", "ok");
}
```

## 7. Official References

- [Spring Security 6 Official Reference](https://docs.spring.io/spring-security/reference/index.html)
- [Spring Security - Method Security (`@PreAuthorize`)](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html)
- [JJWT (Java JWT) Official Repository](https://github.com/jwtk/jjwt)

---

## Mini Challenges

### Challenge 1: Why Prefix `ROLE_` in `SimpleGrantedAuthority`?
In `JwtAuthFilter` we created `new SimpleGrantedAuthority("ROLE_" + role.toUpperCase())`, yet in `@PreAuthorize` we wrote `hasRole('ADMIN')` without `ROLE_`. Why?

<details>
<summary>Show solution</summary>

By convention, Spring Security's `hasRole('ADMIN')` automatically prepends `"ROLE_"` internally and checks for `"ROLE_ADMIN"`. If your `GrantedAuthority` omits the `"ROLE_"` prefix, `hasRole('ADMIN')` denies access with `403 Forbidden` (unless you switch to `hasAuthority('ADMIN')`).

</details>

### Challenge 2: Why Permit Only `/actuator/health/**` Instead of `/actuator/**`?
In `SecurityConfig`, we allowed `/actuator/health/**` publicly, not `/actuator/**`. Why is exposing all `/actuator/**` endpoints publicly a severe security risk?

<details>
<summary>Show solution</summary>

Other Actuator endpoints such as `/actuator/env`, `/actuator/heapdump`, `/actuator/beans`, and `/actuator/mappings` can leak environment configuration, internal route layouts, and live JVM memory contents (including secrets/tokens in heap dumps!). Only `/actuator/health/liveness` and `/actuator/health/readiness` should be open for Kubernetes probes, while `/actuator/prometheus` stays restricted to internal cluster scraping.

</details>

---

**Previous part:** [Part 3 - Spring Data JPA, PostgreSQL, Flyway, & N+1 Queries](/en/blog/springboot-dasar-03-spring-data-jpa-postgresql-flyway) | **Next part:** [Part 5 - Enterprise Banking & Fintech Scale: Redis Caching (`@Cacheable`) & Event-Driven Kafka (`@KafkaListener` + DLT)](/en/blog/springboot-dasar-05-redis-cache-kafka-event-driven)
