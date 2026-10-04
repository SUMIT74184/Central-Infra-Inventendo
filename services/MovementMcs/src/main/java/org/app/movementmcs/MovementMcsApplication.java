package org.app.movementmcs;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.cloud.openfeign.EnableFeignClients;

@EnableScheduling
@SpringBootApplication
@EnableFeignClients
public class MovementMcsApplication {


    public static void main(String[] args) {
        SpringApplication.run(MovementMcsApplication.class, args);
    }

}
