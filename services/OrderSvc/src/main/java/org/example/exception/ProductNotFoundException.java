package org.example.exception;

/** An order line refers to a product that does not exist for this tenant. Maps to 400. */
public class ProductNotFoundException extends RuntimeException {
    public ProductNotFoundException(String message) {
        super(message);
    }
}
