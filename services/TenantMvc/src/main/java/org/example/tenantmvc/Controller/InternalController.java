package org.example.tenantmvc.Controller;

import lombok.RequiredArgsConstructor;
import org.example.tenantmvc.Service.TenantService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Endpoints for other services only. The API gateway has no route to /internal/**, and service
 * ports are not published, so browsers cannot call these.
 */
@RestController
@RequestMapping("/internal")
@RequiredArgsConstructor
public class InternalController {

    private final TenantService tenantService;

    /** Called by the auth service during sign-up: creates an organisation and its first tenant. */
    @PostMapping("/organizations")
    public ResponseEntity<Map<String, String>> registerOrganization(@RequestBody Map<String, String> request) {
        String name = request.get("name");
        String contactEmail = request.get("contactEmail");
        if (name == null || name.isBlank() || contactEmail == null || contactEmail.isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(tenantService.registerOrganization(name.trim(), contactEmail.trim()));
    }
}
