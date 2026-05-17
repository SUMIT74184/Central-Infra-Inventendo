package org.example.billingpayment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
public class BillingPaymentApplication {

    public static void main(String[] args) {
        SpringApplication.run(BillingPaymentApplication.class, args);
    }

}
