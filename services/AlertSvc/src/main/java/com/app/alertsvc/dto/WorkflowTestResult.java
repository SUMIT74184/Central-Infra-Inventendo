package com.app.alertsvc.dto;

import lombok.*;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkflowTestResult {
    private boolean matched;
    private boolean scopeMatched;
    private List<CheckResult> checks;
    private List<String> actionsToRun;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CheckResult {
        /** SCOPE or CONDITION */
        private String kind;
        private String field;
        private String operator;
        private String expected;
        private String actual;
        private boolean passed;
    }
}
