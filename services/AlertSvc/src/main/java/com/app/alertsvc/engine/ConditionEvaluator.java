package com.app.alertsvc.engine;

import com.app.alertsvc.dto.WorkflowTestResult.CheckResult;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;

/**
 * Sandboxed evaluator for declarative workflow conditions (agent.md Part II §5B).
 * Numbers compare numerically, everything else compares as case-insensitive text.
 */
@Component
public class ConditionEvaluator {

    public static final Set<String> OPERATORS = Set.of("EQUALS", "NOT_EQUALS", "GREATER_THAN", "LESS_THAN", "CONTAINS");

    public CheckResult check(String kind, String field, String operator, String expected, Map<String, Object> payload) {
        Object actual = payload.get(field);
        boolean passed = actual != null && evaluate(actual, operator, expected);
        return CheckResult.builder()
                .kind(kind)
                .field(field)
                .operator(operator)
                .expected(expected)
                .actual(actual == null ? null : actual.toString())
                .passed(passed)
                .build();
    }

    private boolean evaluate(Object actual, String operator, String expected) {
        BigDecimal actualNum = toNumber(actual);
        BigDecimal expectedNum = toNumber(expected);
        String op = operator.toUpperCase();

        if (actualNum != null && expectedNum != null) {
            int cmp = actualNum.compareTo(expectedNum);
            return switch (op) {
                case "EQUALS" -> cmp == 0;
                case "NOT_EQUALS" -> cmp != 0;
                case "GREATER_THAN" -> cmp > 0;
                case "LESS_THAN" -> cmp < 0;
                case "CONTAINS" -> actual.toString().contains(expected);
                default -> false;
            };
        }

        String actualStr = actual.toString();
        return switch (op) {
            case "EQUALS" -> actualStr.equalsIgnoreCase(expected);
            case "NOT_EQUALS" -> !actualStr.equalsIgnoreCase(expected);
            case "CONTAINS" -> actualStr.toLowerCase().contains(expected.toLowerCase());
            default -> false;
        };
    }

    private BigDecimal toNumber(Object value) {
        if (value instanceof Number n) {
            return new BigDecimal(n.toString());
        }
        if (value instanceof String s && !s.isBlank()) {
            try {
                return new BigDecimal(s.trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }
}
