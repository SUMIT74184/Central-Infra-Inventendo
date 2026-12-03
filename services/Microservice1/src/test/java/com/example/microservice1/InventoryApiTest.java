package com.example.microservice1;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** HTTP behaviour: status codes, error bodies, CSV import/export. */
@AutoConfigureMockMvc
class InventoryApiTest extends IntegrationTestBase {

    @Autowired
    MockMvc mvc;

    @Test
    void insufficientStockIs409WithJsonError() throws Exception {
        String tenant = newTenant();
        Long id = createItem(tenant, "API-1", 2, 0).getId();

        mvc.perform(put("/api/v1/inventory/reserve/" + id).param("quantity", "5").header("X-Tenant-Id", tenant))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("insufficient_stock"));
    }

    @Test
    void productOfAnotherTenantIs404() throws Exception {
        Long id = createItem(newTenant(), "API-2", 2, 0).getId();

        mvc.perform(get("/api/v1/inventory/product/" + id).header("X-Tenant-Id", newTenant()))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/inventory/product/" + id))
                .andExpect(status().isBadRequest()); // tenant header is mandatory
    }

    @Test
    void csvImportCreatesUpdatesAndReportsBadRows() throws Exception {
        String tenant = newTenant();
        createItem(tenant, "CSV-EXISTING", 5, 1);

        String csv = "﻿sku,productName,quantity,reorderLevel,maxStockLevel,unitPrice,warehouseId,category\n"
                + "CSV-NEW,\"Basmati Rice, 25kg\",40,10,200,1250.00,1,Grocery\n"
                + "CSV-EXISTING,,99,,,,,\n"
                + "CSV-BAD,Broken,-3,1,10,5,1,\n"
                + "CSV-MISSING,Only name,,,,,,\n";
        MockMultipartFile file = new MockMultipartFile("file", "stock.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));

        // Dry run: reports, writes nothing.
        mvc.perform(multipart("/api/v1/inventory/import").file(file).param("dryRun", "true").header("X-Tenant-Id", tenant))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.created").value(1))
                .andExpect(jsonPath("$.updated").value(1))
                .andExpect(jsonPath("$.failed").value(2));
        assertThat(inventoryService.getAllInventoryForTenant(tenant)).hasSize(1);

        mvc.perform(multipart("/api/v1/inventory/import").file(file).header("X-Tenant-Id", tenant))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(4))
                .andExpect(jsonPath("$.created").value(1))
                .andExpect(jsonPath("$.updated").value(1))
                .andExpect(jsonPath("$.errors[*].sku", containsInAnyOrder("CSV-BAD", "CSV-MISSING")))
                .andExpect(jsonPath("$.errors[?(@.sku=='CSV-BAD')].message", hasItem(containsString("negative"))));

        assertThat(inventoryService.getInventoryBySku("CSV-NEW", tenant).getProductName()).isEqualTo("Basmati Rice, 25kg");
        assertThat(inventoryService.getInventoryBySku("CSV-EXISTING", tenant).getQuantity()).isEqualTo(99);
    }

    @Test
    void csvExportRoundTripsAndGuardsAgainstFormulaInjection() throws Exception {
        String tenant = newTenant();
        createItem(tenant, "=HYPERLINK(\"x\")", 3, 1);
        createItem(tenant, "PLAIN-1", 4, 1);

        String body = mvc.perform(get("/api/v1/inventory/export").header("X-Tenant-Id", tenant))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("attachment")))
                .andReturn().getResponse().getContentAsString();

        assertThat(body).startsWith("sku,productName,description");
        assertThat(body).contains("PLAIN-1,Product PLAIN-1");
        assertThat(body).contains("'=HYPERLINK");
        assertThat(body).doesNotContain("\n=HYPERLINK");
    }

    @Test
    void supplierValidationErrorsAre400() throws Exception {
        mvc.perform(post("/api/v1/suppliers").header("X-Tenant-Id", newTenant())
                        .contentType("application/json").content("{\"code\":\"\",\"name\":\"\",\"email\":\"nope\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.code").exists())
                .andExpect(jsonPath("$.fields.email").exists());
    }
}
