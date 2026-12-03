package org.example.exception;

/** Inventory could not be reached; the order was not placed or changed. Maps to 503. */
public class InventoryUnavailableException extends RuntimeException {
    public InventoryUnavailableException(String message) {
        super(message);
    }
}
