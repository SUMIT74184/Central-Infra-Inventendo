package com.app.apigateways.apigateway;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {
        // 64 random bytes, test only
        "JWT_SECRET=vRc3U0W9R/s6V4cMMIs03f3/oqB8Je8Dc4CUSYoiffXr/fO9TfBP+OzzOpsKtS7V/paP9z6uN3YDEn7hhpYvKw==",
        "INVENTORYOS_EDITION=cloud"
})
class ApiGatewayApplicationTests {

    @Test
    void contextLoads() {
    }
}
