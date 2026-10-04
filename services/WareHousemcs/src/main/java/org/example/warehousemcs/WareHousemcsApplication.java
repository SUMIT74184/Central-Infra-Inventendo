package org.example.warehousemcs;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableScheduling
@SpringBootApplication
public class WareHousemcsApplication {

    public static void main(String[] args) {
        SpringApplication.run(WareHousemcsApplication.class, args);
    }

}
