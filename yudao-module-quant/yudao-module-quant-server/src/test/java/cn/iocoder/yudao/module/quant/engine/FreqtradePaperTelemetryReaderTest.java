package cn.iocoder.yudao.module.quant.engine;

import cn.iocoder.yudao.module.quant.dal.PaperExecutionRepository;
import cn.iocoder.yudao.module.quant.dal.PaperOrderRepository;
import cn.iocoder.yudao.module.quant.service.PaperOrderReconciliationService;
import cn.iocoder.yudao.module.quant.model.PaperOrder;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class FreqtradePaperTelemetryReaderTest {
    @TempDir Path work;
    private final FreqtradePaperTelemetryReader reader = new FreqtradePaperTelemetryReader();

    @Test
    void validOrdersPreserveAmountsAndAllowUnfilledNullValues() throws Exception {
        database();
        execute("UPDATE orders SET price=NULL,filled=NULL,cost=NULL,status='open',ft_is_open=1 WHERE id=1");
        var result = reader.readOrders(work);
        assertTrue(result.available());
        var order = result.orders().getFirst();
        assertEquals("order-1", order.sourceOrderId());
        assertEquals("OPEN", order.status());
        assertEquals(0, BigDecimal.ONE.compareTo(order.amount()));
        assertEquals(BigDecimal.ZERO, order.price());
        assertEquals(BigDecimal.ZERO, order.filled());
        assertEquals(BigDecimal.ZERO, order.cost());
    }

    @ParameterizedTest
    @CsvSource({"price,broken", "amount,NaN", "filled,Infinity", "cost,broken",
            "amount,NULL", "amount,-1", "filled,-1", "cost,-1"})
    void invalidNumericFactsRejectEntireRead(String field, String sqlValue) throws Exception {
        database();
        execute("INSERT INTO orders SELECT 2,'order-2',status,price,amount,filled,cost,ft_is_open FROM orders");
        String literal = Set.of("broken", "NaN", "Infinity").contains(sqlValue) ? "'" + sqlValue + "'" : sqlValue;
        execute("UPDATE orders SET " + field + "=" + literal + " WHERE id=2");
        var result = reader.readOrders(work);
        assertFalse(result.available());
        assertTrue(result.orders().isEmpty());
        assertTrue(result.error().contains(field));
        assertFalse(result.error().contains("broken"));
    }

    @Test
    void missingNumericColumnFailsInsteadOfDefaultingToZero() throws Exception {
        database();
        execute("ALTER TABLE orders DROP COLUMN filled");
        var result = reader.readOrders(work);
        assertFalse(result.available());
        assertTrue(result.error().contains("filled"));
    }

    @Test
    void missingIdentifiersFailInsteadOfSkippingTheOrder() throws Exception {
        database();
        execute("UPDATE orders SET id=NULL,order_id=NULL");
        assertFalse(reader.readOrders(work).available());
    }

    @Test
    void emptyDatabaseOrdersRemainAValidCompleteRead() throws Exception {
        database();
        execute("DELETE FROM orders");
        assertTrue(reader.readOrders(work).available());
        assertTrue(reader.readOrders(work).orders().isEmpty());
    }

    @Test
    void invalidReadRecordsFailureWithoutChangingLedger() throws Exception {
        database();
        execute("UPDATE orders SET cost='broken'");
        var executions = new PaperExecutionRepository(null) {
            @Override public Map<String, Object> get(long tenant, long owner, String execution) {
                return Map.of("status", "RUNNING");
            }
            @Override public Map<String, Object> preview(String execution) {
                return Map.of("workDirectory", work.toString());
            }
        };
        class RecordingOrders extends PaperOrderRepository {
            int updates;
            String status;
            String error;
            RecordingOrders() { super(null); }
            @Override public void upsert(String execution, long tenant, long owner, String key, PaperOrder order, long now) {
                updates++;
            }
            @Override public int markMissingUnknown(String execution, long seenAt) { updates++; return 0; }
            @Override public void reconciliation(String execution, long tenant, long owner, int count,
                                                 String status, String hash, String error, long now) {
                this.status = status;
                this.error = error;
            }
            @Override public List<Map<String, Object>> reconciliations(long tenant, long owner, String execution) {
                return List.of(Map.of("reconciliationStatus", status));
            }
        }
        var orders = new RecordingOrders();
        var service = new PaperOrderReconciliationService(executions, orders, reader);
        assertEquals("FAILED", service.reconcile(1, 10, "execution").get("reconciliationStatus"));
        assertEquals(0, orders.updates);
        assertTrue(orders.error.contains("cost"));
    }

    private void database() throws Exception {
        execute("CREATE TABLE orders(id INTEGER,order_id TEXT,status TEXT,price,amount,filled,cost,ft_is_open BOOLEAN)");
        execute("INSERT INTO orders VALUES(1,'order-1','closed',100,1,1,100,0)");
    }

    private void execute(String sql) throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:sqlite:" + work.resolve("tradesv3.dryrun.sqlite"));
             var statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }
}
