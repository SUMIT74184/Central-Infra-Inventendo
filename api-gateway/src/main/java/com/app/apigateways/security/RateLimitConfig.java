package com.app.apigateways.security;

import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;

/** Sign-in, sign-up and token refresh are rate limited per client IP to slow password guessing. */
@Configuration
public class RateLimitConfig {

    @Bean
    public KeyResolver clientIpKeyResolver() {
        return exchange -> {
            // The bundled nginx overwrites X-Real-IP with the address it received the request from.
            String ip = exchange.getRequest().getHeaders().getFirst("X-Real-IP");
            if (ip == null || ip.isBlank()) {
                InetSocketAddress remote = exchange.getRequest().getRemoteAddress();
                ip = remote != null && remote.getAddress() != null ? remote.getAddress().getHostAddress() : "unknown";
            }
            return Mono.just(ip);
        };
    }
}
