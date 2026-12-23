package cn.iocoder.yudao.module.quant.service;

import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class TradeSettlementTest {
    private static final String TASK = """
            {"startDate":"2025-01-18","endDate":"2025-01-25","startingBalance":1000,"fee":0.001,
             "pair":"BTC/USDT","timeframe":"1h"}
            """;
    private static final String RESULT = """
            {"pair":"BTC/USDT","timeframe":"1h","totalTrades":2,"netProfit":-0.40,"returnRatio":-0.0004,"trades":[
              {"instrument":"BTC/USDT","openedAt":"2025-01-18T00:00:00Z","closedAt":"2025-01-19T00:00:00Z",
               "isShort":false,"isOpen":false,"exitReason":"roi","amount":1,"open_rate":100,"close_rate":110,
               "fee_open":0.001,"fee_close":0.001,"netProfit":9.79},
              {"instrument":"BTC/USDT","openedAt":"2025-01-24T23:00:00Z","closedAt":"2025-01-25T08:00:00+08:00",
               "isShort":false,"isOpen":true,"exitReason":"force_exit","amount":1,"open_rate":100,"close_rate":90,
               "fee_open":0.001,"fee_close":0.001,"netProfit":-10.19}]}
            """;

    private Map<String, Object> costs(String task, String result) {
        var validation = new TradeCostSensitivity.Validation("2025-01-18", "2025-01-25", new BigDecimal("0.001"), task);
        return TradeCostSensitivity.calculate(result, new BigDecimal("1000"), 20, 10, validation);
    }

    @Test void endBoundarySettlementHasTheSameCashFlowsAndDrawdownAsAClosedFill() {
        var costs = costs(TASK, RESULT);
        assertEquals(true, costs.get("available"));
        assertEquals(2, costs.get("tradeCount"));
        assertEquals(0, new BigDecimal("-1.20").compareTo((BigDecimal) costs.get("adjustedNetProfit")));
        assertEquals(costs(TASK, RESULT.replace("\"isOpen\":true", "\"isOpen\":false")), costs);
    }

    @Test void unresolvedOrIncompleteTradeInvalidatesTheWholeEstimate() {
        for (String invalid : new String[]{
                RESULT.replace("force_exit", "exit_signal"),
                RESULT.replace("08:00:00+08:00", "08:00:00.001+08:00"),
                RESULT.replace("\"close_rate\":90", "\"close_rate\":null"),
                RESULT.replace("2025-01-24T23:00:00Z", "2025-01-18T23:00:00Z"),
                RESULT.replace("-0.0004", "-0.004"),
                RESULT.replace("-10.19", "-10.15")}) {
            var costs = costs(TASK, invalid);
            assertEquals("MISSING_OR_UNSUPPORTED_TRADE_EVIDENCE", costs.get("reason"));
            assertFalse(costs.containsKey("tradeCount"));
        }
    }

    @Test void taskDatesCapitalFeesAndMarketMustMatch() {
        for (String invalid : new String[]{
                TASK.replace("2025-01-18", "2025-01-17"), TASK.replace("2025-01-25", "2025-01-26"),
                TASK.replace("1000", "2000"), TASK.replace("0.001", "0.002"),
                TASK.replace("BTC", "ETH"), TASK.replace("1h", "4h"), "{}"}) {
            assertEquals(false, costs(invalid, RESULT).get("available"));
        }
    }
}
