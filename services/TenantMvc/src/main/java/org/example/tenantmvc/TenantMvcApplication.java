package org.example.tenantmvc;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableScheduling;
//import org.springframework.cloud.netflix.eureka.server.EnableEurekaServer;

@SpringBootApplication
//@EnableEurekaServer
@EnableCaching
@EnableScheduling
public class TenantMvcApplication {

    public static void main(String[] args) {
        SpringApplication.run(TenantMvcApplication.class, args);
    }

}
