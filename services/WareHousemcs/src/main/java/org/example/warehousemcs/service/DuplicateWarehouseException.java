package org.example.warehousemcs.service;

/** The tenant already has a warehouse with this code (answered with 409). */
public class DuplicateWarehouseException extends RuntimeException {
    public DuplicateWarehouseException(String message) {
        super(message);
    }
}
