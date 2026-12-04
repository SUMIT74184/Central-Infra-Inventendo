package org.example.billingpayment.Config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class GatewayIdentityFilterTest {

    @Test
    void buildsTheUserFromGatewayHeadersAndClearsItAfterwards() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.addHeader("X-User-Email", "a@x.test");
        req.addHeader("X-User-Roles", "TENANT_ADMIN,MANAGER");
        AtomicReference<Authentication> seen = new AtomicReference<>();
        new GatewayIdentityFilter().doFilter(req, new MockHttpServletResponse(),
                (rq, rs) -> seen.set(SecurityContextHolder.getContext().getAuthentication()));
        assertThat(seen.get().getName()).isEqualTo("a@x.test");
        assertThat(seen.get().getAuthorities()).extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_TENANT_ADMIN", "ROLE_MANAGER");
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    void noHeadersMeansAnonymous() throws Exception {
        AtomicReference<Authentication> seen = new AtomicReference<>();
        new GatewayIdentityFilter().doFilter(new MockHttpServletRequest(), new MockHttpServletResponse(),
                (rq, rs) -> seen.set(SecurityContextHolder.getContext().getAuthentication()));
        assertThat(seen.get()).isNull();
    }
}
