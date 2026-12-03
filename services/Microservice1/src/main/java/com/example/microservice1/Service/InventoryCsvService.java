package com.example.microservice1.Service;

import com.example.microservice1.Dto.InventoryRequest;
import com.example.microservice1.Dto.procurement.ImportResult;
import com.example.microservice1.Dto.procurement.ImportResult.RowError;
import com.example.microservice1.Repository.InventoryRepository;
import com.example.microservice1.model.Inventory;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVPrinter;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Writer;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * CSV import/export of products and stock levels.
 *
 * Columns (header row required, order free, names case-insensitive):
 *   sku*, productName*, quantity*, reorderLevel*, maxStockLevel*, unitPrice*, warehouseId*,
 *   description, category, warehouseName, location, status
 * (* required for new SKUs). Export adds read-only reservedQuantity and availableQuantity,
 * which import ignores.
 *
 * Import upserts by SKU. Each row is its own transaction, so a bad row is reported and the rest
 * still apply. With dryRun=true nothing is written. Quantity cannot be set below what is reserved.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class InventoryCsvService {

    public static final int MAX_ROWS = 5000;

    static final List<String> COLUMNS = List.of(
            "sku", "productName", "description", "category", "quantity", "reservedQuantity", "availableQuantity",
            "reorderLevel", "maxStockLevel", "unitPrice", "warehouseId", "warehouseName", "location", "status");

    private static final List<String> REQUIRED_FOR_NEW = List.of(
            "sku", "productName", "quantity", "reorderLevel", "maxStockLevel", "unitPrice", "warehouseId");

    private final InventoryRepository inventoryRepository;
    private final InventoryService inventoryService;
    private final Validator validator;

    // ------------------------------------------------------------------ export

    public void export(String tenantId, Writer out) throws IOException {
        try (CSVPrinter printer = new CSVPrinter(out, CSVFormat.DEFAULT.builder().setHeader(COLUMNS.toArray(String[]::new)).build())) {
            for (Inventory i : inventoryRepository.findByTenantIdOrderBySkuAsc(tenantId)) {
                printer.printRecord(
                        safe(i.getSku()), safe(i.getProductName()), safe(i.getDescription()), safe(i.getCategory()),
                        i.getQuantity(), i.getReservedQuantity(), i.getAvailableQuantity(),
                        i.getReorderLevel(), i.getMaxStockLevel(), i.getUnitPrice(),
                        safe(i.getWarehouseId()), safe(i.getWarehouseName()), safe(i.getLocation()),
                        safe(i.getInventoryStatus()));
            }
        }
    }

    /**
     * Spreadsheet apps execute cells that start with = + - @ as formulas ("CSV injection").
     * Text cells starting with those are prefixed with an apostrophe; import strips it again.
     */
    static String safe(String value) {
        if (value == null || value.isEmpty()) return value;
        char c = value.charAt(0);
        return (c == '=' || c == '+' || c == '-' || c == '@' || c == '\t' || c == '\r') ? "'" + value : value;
    }

    // ------------------------------------------------------------------ import

    public ImportResult importCsv(InputStream in, String tenantId, boolean dryRun) throws IOException {
        CSVFormat format = CSVFormat.DEFAULT.builder()
                .setHeader().setSkipHeaderRecord(true).setIgnoreHeaderCase(true)
                .setTrim(true).setIgnoreEmptyLines(true).build();

        List<RowError> errors = new ArrayList<>();
        int created = 0, updated = 0, total = 0;

        try (CSVParser parser = format.parse(new InputStreamReader(stripBom(in), StandardCharsets.UTF_8))) {
            Map<String, String> headers = new HashMap<>();
            parser.getHeaderNames().forEach(h -> headers.put(h.trim().toLowerCase(Locale.ROOT), h));
            if (!headers.containsKey("sku")) {
                throw new IllegalArgumentException("The CSV must have a header row with at least a 'sku' column. "
                        + "Expected columns: " + String.join(", ", COLUMNS));
            }

            Set<String> seen = new HashSet<>();
            for (CSVRecord record : parser) {
                total++;
                int rowNumber = (int) record.getRecordNumber() + 1; // +1 for the header line
                if (total > MAX_ROWS) {
                    throw new IllegalArgumentException("Too many rows: the limit is " + MAX_ROWS + " per file");
                }
                String sku = get(record, headers, "sku");
                try {
                    if (sku == null) {
                        throw new IllegalArgumentException("sku is empty");
                    }
                    if (!seen.add(sku)) {
                        throw new IllegalArgumentException("duplicate SKU in this file");
                    }
                    boolean exists = inventoryRepository.existsBySkuAndTenantId(sku, tenantId);
                    InventoryRequest request = toRequest(record, headers, exists);
                    if (!exists) {
                        validate(request);
                    }
                    if (!dryRun) {
                        if (exists) {
                            inventoryService.updateInventory(sku, request, tenantId);
                        } else {
                            inventoryService.createInventory(request, tenantId);
                        }
                    }
                    if (exists) updated++; else created++;
                } catch (RuntimeException e) {
                    errors.add(new RowError(rowNumber, sku, e.getMessage()));
                }
            }
        }
        log.info("CSV import for tenant {} (dryRun={}): {} rows, {} created, {} updated, {} failed",
                tenantId, dryRun, total, created, updated, errors.size());
        return new ImportResult(dryRun, total, created, updated, errors.size(), errors);
    }

    private InventoryRequest toRequest(CSVRecord record, Map<String, String> headers, boolean exists) {
        if (!exists) {
            List<String> missing = REQUIRED_FOR_NEW.stream().filter(c -> get(record, headers, c) == null).toList();
            if (!missing.isEmpty()) {
                throw new IllegalArgumentException("new SKU needs: " + String.join(", ", missing));
            }
        }
        InventoryRequest r = new InventoryRequest();
        r.setSku(get(record, headers, "sku"));
        r.setProductName(get(record, headers, "productName"));
        r.setDescription(get(record, headers, "description"));
        r.setCategory(get(record, headers, "category"));
        r.setQuantity(intValue(record, headers, "quantity"));
        r.setReorderLevel(intValue(record, headers, "reorderLevel"));
        r.setMaxStockLevel(intValue(record, headers, "maxStockLevel"));
        r.setUnitPrice(decimalValue(record, headers, "unitPrice"));
        r.setWarehouseId(get(record, headers, "warehouseId"));
        r.setWarehouseName(get(record, headers, "warehouseName"));
        r.setLocation(get(record, headers, "location"));
        String status = get(record, headers, "status");
        if (status != null) {
            String upper = status.toUpperCase(Locale.ROOT);
            if (!Set.of("ACTIVE", "INACTIVE", "DISCONTINUED").contains(upper)) {
                throw new IllegalArgumentException("status must be ACTIVE, INACTIVE or DISCONTINUED");
            }
            r.setInventoryStatus(upper);
        }
        return r;
    }

    private void validate(InventoryRequest request) {
        Set<ConstraintViolation<InventoryRequest>> violations = validator.validate(request);
        if (!violations.isEmpty()) {
            throw new IllegalArgumentException(violations.stream()
                    .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                    .sorted().reduce((a, b) -> a + "; " + b).orElse("invalid row"));
        }
    }

    private static String get(CSVRecord record, Map<String, String> headers, String column) {
        String header = headers.get(column.toLowerCase(Locale.ROOT));
        if (header == null || !record.isMapped(header) || !record.isSet(header)) return null;
        String value = record.get(header);
        if (value == null || value.isBlank()) return null;
        value = value.trim();
        // Undo the export's CSV-injection guard.
        if (value.length() > 1 && value.charAt(0) == '\'' && "=+-@".indexOf(value.charAt(1)) >= 0) {
            value = value.substring(1);
        }
        return value;
    }

    private static Integer intValue(CSVRecord record, Map<String, String> headers, String column) {
        String v = get(record, headers, column);
        if (v == null) return null;
        int parsed;
        try {
            parsed = Integer.parseInt(v);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(column + " must be a whole number, got '" + v + "'");
        }
        if (parsed < 0) {
            throw new IllegalArgumentException(column + " cannot be negative");
        }
        return parsed;
    }

    private static BigDecimal decimalValue(CSVRecord record, Map<String, String> headers, String column) {
        String v = get(record, headers, column);
        if (v == null) return null;
        BigDecimal parsed;
        try {
            parsed = new BigDecimal(v);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(column + " must be a number, got '" + v + "'");
        }
        if (parsed.signum() <= 0) {
            throw new IllegalArgumentException(column + " must be greater than zero");
        }
        return parsed;
    }

    /** Excel saves "CSV UTF-8" with a byte-order mark, which would otherwise end up in the first header. */
    private static InputStream stripBom(InputStream in) throws IOException {
        java.io.PushbackInputStream pb = new java.io.PushbackInputStream(in, 3);
        byte[] bom = new byte[3];
        int n = pb.read(bom, 0, 3);
        if (n == 3 && (bom[0] & 0xFF) == 0xEF && (bom[1] & 0xFF) == 0xBB && (bom[2] & 0xFF) == 0xBF) {
            return pb;
        }
        if (n > 0) pb.unread(bom, 0, n);
        return pb;
    }
}
