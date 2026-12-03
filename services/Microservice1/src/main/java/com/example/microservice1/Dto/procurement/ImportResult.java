package com.example.microservice1.Dto.procurement;

import java.util.List;

/** Outcome of a CSV import. Rows are applied independently: one bad row does not block the others. */
public record ImportResult(boolean dryRun, int totalRows, int created, int updated, int failed, List<RowError> errors) {

    public record RowError(int row, String sku, String message) {
    }
}
