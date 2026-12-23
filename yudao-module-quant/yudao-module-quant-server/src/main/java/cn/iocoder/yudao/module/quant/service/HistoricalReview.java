package cn.iocoder.yudao.module.quant.service;

import cn.iocoder.yudao.framework.common.util.json.JsonUtils;
import cn.iocoder.yudao.module.quant.engine.HistoricalMarket;
import tools.jackson.databind.JsonNode;
import java.time.*;
import java.util.*;

/** Hour-close liquidation-value estimate. It is deliberately distinct from engine intrabar drawdown. */
public final class HistoricalReview {
    private HistoricalReview() {}
    public record Trade(int number, long openedAt, long closedAt, double amount, double openPrice,
                        double closePrice, double openFee, double closeFee, double netProfit, String exitReason) {}
    public record Point(long time, double equity, double buyHold, double drawdownRatio) {}
    public record Month(String month, double realizedNetProfit, double realizedReturnRatio, int trades) {}
    private static final double TOLERANCE = .00001;
    record Trades(List<Trade> ordered, double netProfit) {}

    private static double number(JsonNode node, String field) {
        var value = node.path(field);
        if (!value.isNumber() || !Double.isFinite(value.asDouble())) throw new IllegalArgumentException("成交证据缺失或无效: " + field);
        return value.asDouble();
    }
    private static long timestamp(JsonNode node, String field) {
        var value = node.path(field);
        if (!value.isString()) throw new IllegalArgumentException("成交时间缺失或无效: " + field);
        return OffsetDateTime.parse(value.asString().replace(' ', 'T')).toInstant().toEpochMilli();
    }

    /** Validate the persisted result format before completion and again when reading historical tasks. */
    static Trades validateTrades(String json, double balance, double fee, long start, long end, HistoricalMarket market) {
        return validateTrades(JsonUtils.getObjectMapper().readTree(json), balance, fee, start, end, market);
    }
    static Trades validateTrades(JsonNode root, double balance, double fee, long start, long end, HistoricalMarket market) {
        if (!Double.isFinite(balance) || balance <= 0 || !Double.isFinite(fee) || fee < 0 || fee > .01 || start >= end)
            throw new IllegalArgumentException("回测本金、费率或区间无效");
        // Early BTC/USDT 1h results did not include market metadata.
        if ((!market.executionCompatible() || root.has("pair") || root.has("timeframe"))
                && (!market.pair().equals(root.path("pair").asText()) || !market.timeframe().equals(root.path("timeframe").asText())))
            throw new IllegalArgumentException("回测市场或周期不符");
        var count = root.path("totalTrades");
        var rows = root.path("trades");
        if (!rows.isArray() || !count.isIntegralNumber() || !count.canConvertToInt() || count.asInt() != rows.size())
            throw new IllegalArgumentException("成交数不一致");
        List<Trade> trades = new ArrayList<>();
        for (var t : rows) {
            var reason = t.path("exitReason");
            if (!reason.isString() || reason.asString().isBlank()) throw new IllegalArgumentException("成交退出原因无效");
            String exit = reason.asString();
            long opened = timestamp(t, "openedAt"), closed = timestamp(t, "closedAt");
            // Freqtrade may mark a final force_exit as is_open despite providing a closing fill.
            if (!market.pair().equals(t.path("instrument").asText()) || !t.path("isShort").isBoolean()
                    || t.path("isShort").asBoolean() || !t.path("isOpen").isBoolean()
                    || (t.path("isOpen").asBoolean() && (!"force_exit".equals(exit) || closed < end - market.intervalMillis())))
                throw new IllegalArgumentException("不支持的成交市场、方向或未平仓状态");
            if (opened < start || opened >= end || closed < opened || closed > end)
                throw new IllegalArgumentException("成交时间不符");
            double amount = number(t, "amount"), open = number(t, "open_rate"), close = number(t, "close_rate"),
                    fo = number(t, "fee_open"), fc = number(t, "fee_close"), profit = number(t, "netProfit");
            // The backtest command sets one fixed fee for both entry and exit.
            if (amount <= 0 || open <= 0 || close <= 0 || fo != fee || fc != fee)
                throw new IllegalArgumentException("成交数量、价格或费率不符");
            double calculated = amount * (close * (1 - fc) - open * (1 + fo));
            if (!Double.isFinite(calculated) || Math.abs(calculated - profit) > TOLERANCE)
                throw new IllegalArgumentException("逐笔净收益不符");
            trades.add(new Trade(0, opened, closed, amount, open, close, fo, fc, profit, exit));
        }
        trades.sort(Comparator.comparingLong(Trade::openedAt).thenComparingLong(Trade::closedAt));
        long previousClose = start;
        double total = 0;
        for (int i = 0; i < trades.size(); i++) {
            var t = trades.get(i);
            double cost = t.amount * t.openPrice * (1 + t.openFee);
            if (t.openedAt < previousClose || !Double.isFinite(cost) || cost > balance + total + TOLERANCE)
                throw new IllegalArgumentException("成交重叠或资金不足");
            previousClose = t.closedAt;
            total += t.netProfit;
            trades.set(i, new Trade(i + 1, t.openedAt, t.closedAt, t.amount, t.openPrice, t.closePrice,
                    t.openFee, t.closeFee, t.netProfit, t.exitReason));
        }
        double tolerance = trades.isEmpty() ? 0 : TOLERANCE;
        if (!Double.isFinite(total) || Math.abs(total - number(root, "netProfit")) > tolerance
                || Math.abs(total / balance - number(root, "returnRatio")) > tolerance)
            throw new IllegalArgumentException("成交净收益或收益率与汇总不一致");
        return new Trades(trades, total);
    }
    public static Map<String, Object> calculate(String json, double balance, double fee, long start, long end,
                                               List<List<Number>> candles) {
        return calculate(json,balance,fee,start,end,candles,new HistoricalMarket("BTC/USDT","1h"));
    }
    public static Map<String,Object> calculate(String json,double balance,double fee,long start,long end,
                                               List<List<Number>> candles,HistoricalMarket market) {
        try {
            long interval = market.intervalMillis();
            if (candles.isEmpty() || candles.size() > 8784) throw new IllegalArgumentException();
            var trades = validateTrades(json, balance, fee, start, end, market);
            var ordered = trades.ordered();
            double total = trades.netProfit();
            long expected = start;
            for (var c : candles) {
                if (c.size() != 6 || c.getFirst().longValue() != expected) throw new IllegalArgumentException();
                for (int i=1; i<6; i++) if (!Double.isFinite(c.get(i).doubleValue()) || c.get(i).doubleValue()<0
                        || (i<5 && c.get(i).doubleValue()==0)) throw new IllegalArgumentException();
                if (c.get(2).doubleValue()<Math.max(c.get(1).doubleValue(),c.get(4).doubleValue())
                        || c.get(3).doubleValue()>Math.min(c.get(1).doubleValue(),c.get(4).doubleValue())) throw new IllegalArgumentException();
                expected += interval;
            }
            if (expected != end) throw new IllegalArgumentException();
            double firstPrice = candles.getFirst().get(1).doubleValue();
            double heldAmount = balance / (firstPrice * (1+fee));
            List<Point> points = new ArrayList<>();
            points.add(new Point(start, balance, balance, 0));
            int next = 0; double realized = 0, peak = balance, maxDrawdown = 0;
            for (var candle : candles) {
                long time = candle.getFirst().longValue()+interval;
                while (next < ordered.size() && ordered.get(next).closedAt <= time) realized += ordered.get(next++).netProfit;
                double equity = balance + realized;
                if (next < ordered.size()) {
                    var active = ordered.get(next);
                    if (active.openedAt < time) equity += active.amount * (candle.get(4).doubleValue() * (1-active.closeFee)
                            - active.openPrice * (1+active.openFee));
                }
                peak = Math.max(peak, equity);
                double dd = (peak-equity)/peak; maxDrawdown = Math.max(maxDrawdown, dd);
                points.add(new Point(time, equity, heldAmount*candle.get(4).doubleValue()*(1-fee), dd));
            }
            if (next != ordered.size() || Math.abs(points.getLast().equity - balance - total) > TOLERANCE) throw new IllegalArgumentException();
            var months = new TreeMap<String, List<Trade>>();
            for (var c : candles) months.computeIfAbsent(Instant.ofEpochMilli(c.getFirst().longValue()).atOffset(ZoneOffset.UTC).toString().substring(0,7), k -> new ArrayList<>());
            for (var t : ordered) {
                String month = Instant.ofEpochMilli(t.closedAt).atOffset(ZoneOffset.UTC).toString().substring(0,7);
                months.computeIfAbsent(month,k->new ArrayList<>()).add(t);
            }
            List<Month> monthly = new ArrayList<>();
            for (var entry : months.entrySet()) {
                double pnl=entry.getValue().stream().mapToDouble(Trade::netProfit).sum();
                monthly.add(new Month(entry.getKey(),pnl,pnl/balance,entry.getValue().size()));
            }
            var last = points.getLast();
            var summary = Map.of("startingBalance",balance,"netProfit",total,"finalEquity",last.equity,
                    "buyHoldNetProfit",last.buyHold-balance,"buyHoldReturnRatio",(last.buyHold-balance)/balance,
                    "excessReturnRatio",total/balance-(last.buyHold-balance)/balance,
                    "hourCloseMaxDrawdownRatio",maxDrawdown,"fee",fee);
            var review=new LinkedHashMap<String,Object>(Map.of("available",true,"schemaVersion","historical-review/v1","valuation","CANDLE_CLOSE_ESTIMATED_LIQUIDATION",
                    "candles",candles,"points",points,"trades",ordered,"months",monthly,"summary",summary));
            review.put("pair",market.pair()); review.put("timeframe",market.timeframe()); review.put("intervalMillis",interval);
            return review;
        } catch (Exception e) { return BacktestReviewService.unavailable("MISSING_OR_UNSUPPORTED_TRADE_EVIDENCE"); }
    }
}
