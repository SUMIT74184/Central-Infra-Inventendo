package org.app.movementmcs;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
public class MovementMcsApplication {


    public static void main(String[] args) {
        SpringApplication.run(MovementMcsApplication.class, args);
    }

}
