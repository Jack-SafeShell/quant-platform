package cn.iocoder.yudao.module.quant;

import cn.iocoder.yudao.module.quant.api.backtest.LiveControlStopRequest;
import cn.iocoder.yudao.module.quant.dal.*;
import cn.iocoder.yudao.module.quant.engine.LiveTradingClient;
import cn.iocoder.yudao.module.quant.framework.QuantProperties;
import cn.iocoder.yudao.module.quant.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class LiveStopSafetyTest {
    final JdbcTemplate jdbc=LiveAccountBudgetTest.database();
    final QuantProperties props=new QuantProperties();
    final LiveOrderRepository ledger=new LiveOrderRepository(jdbc,props);
    final LiveAutomationRepository sessions=new LiveAutomationRepository(jdbc);
    final LiveControlRepository policies=new LiveControlRepository(jdbc,props);
    final LiveControlService controls=new LiveControlService(policies,null,props,null);
    final Exchange client=new Exchange();
    final LiveOrderService orders=new LiveOrderService(policies,ledger,client,props,controls,
            new DataSourceTransactionManager(jdbc.getDataSource()));
    final LiveAutomationService automation=new LiveAutomationService(sessions,policies,controls,orders,client,props);
    String session;

    class Exchange implements LiveTradingClient {
        final AtomicInteger cancels=new AtomicInteger(),reads=new AtomicInteger();
        boolean cancelTimeout,queryTimeout;
        String state="canceled",returnedId="client";
        Runnable beforeCancel=()->{},beforeQuery=()->{};
        public boolean configured(){return true;}
        public String accountBalance(){throw new AssertionError();}
        public String pendingOrders(){throw new AssertionError();}
        public String placeSpotLimitOrder(String c,String side,String price,String amount){throw new AssertionError();}
        public String cancelOrder(String id){
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            assertEquals("client",id);
            cancels.incrementAndGet();
            beforeCancel.run();
            if(cancelTimeout)throw new IllegalStateException("private-response");
            return "{\"code\":\"0\",\"data\":[{\"sCode\":\"0\"}]}";
        }
        public String getOrder(String id){
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            assertEquals("client",id);
            reads.incrementAndGet();
            beforeQuery.run();
            if(queryTimeout)throw new IllegalStateException("private-response");
            return "{\"code\":\"0\",\"data\":[{\"clOrdId\":\""+returnedId+"\",\"state\":\""+state+"\",\"accFillSz\":\"0\"}]}";
        }
    }

    @BeforeEach void setup() throws Exception {
        props.setLiveExecutionEnabled(true);
        jdbc.execute("CREATE TABLE quant_live_admission_report(id VARCHAR(36) PRIMARY KEY)");
        jdbc.update("INSERT INTO quant_live_admission_report VALUES('report')");
        var control=Files.readString(Path.of("../../sql/quant/019_live_control.sql")).split(";");
        jdbc.execute(control[0]);
        jdbc.execute("ALTER TABLE quant_live_control_policy ADD COLUMN account_id VARCHAR DEFAULT 'okx-primary'");
        jdbc.update("""
                INSERT INTO quant_live_control_policy (id,tenant_id,owner_id,admission_report_id,admission_report_hash,
                    policy_version,exchange_name,pair_symbol,trading_mode,max_order_notional,max_daily_notional,
                    max_total_exposure,max_open_orders,status,created_at,updated_at)
                VALUES ('policy',1,10,'report','hash','v1','okx','BTC/USDT','spot',10,20,20,1,'ARMED_OFFLINE',1,1)
                """);
        for(String sql:control)if(sql.contains("CREATE TABLE IF NOT EXISTS quant_live_control_audit"))jdbc.execute(sql);
        for(String sql:Files.readString(Path.of("../../sql/quant/021_live_automation.sql")).split(";"))
            if(sql.contains("CREATE TABLE IF NOT EXISTS quant_live_automation_session")||
                    sql.contains("CREATE TABLE IF NOT EXISTS quant_live_automation_alert"))jdbc.execute(sql);
        jdbc.execute("CREATE TABLE quant_live_order_token(policy_id VARCHAR,status VARCHAR)");
        jdbc.update("INSERT INTO quant_live_order_token VALUES('policy','ISSUED')");
        session=start();
        ledger.createSubmitting("order","policy","decision",1,10,"client","BTC-USDT","BUY","LIMIT",
                BigDecimal.TEN,BigDecimal.ONE,BigDecimal.TEN,1);
        jdbc.update("UPDATE quant_live_exchange_order SET status='LIVE' WHERE id='order'");
    }
    String start(){return sessions.create("policy",1,10,BigDecimal.TEN,BigDecimal.ONE,BigDecimal.TEN);}
    String gate(){return (String)policies.get(1,10,"policy").get("status");}
    String order(){return (String)ledger.get(1,10,"order").get("status");}
    String stop(){return automation.stop(1,10,session,"stop");}

    @Test void staleStopsLeaveTheNewSessionGateAndOrdersAlone(){
        assertTrue(sessions.stop(session,"RISK_STOPPED","original"));
        String next=start();
        assertEquals("RISK_STOPPED",stop());
        assertEquals("original",sessions.get(1,10,session).get("stopReason"));
        assertEquals(next,sessions.active(1,10,"policy").get("id"));
        assertEquals("ARMED_OFFLINE",gate());
        assertEquals("LIVE",order());
        assertEquals("ISSUED",jdbc.queryForObject("SELECT status FROM quant_live_order_token",String.class));
        assertTrue(policies.audits(1,10,"policy").isEmpty());
        assertEquals(0,client.cancels.get()+client.reads.get());
        assertThrows(IllegalArgumentException.class,()->automation.stop(1,11,next,"foreign"));
    }

    @Test void stopCommitsGateAndSessionBeforeCancelAndChecksTerminalState(){
        client.beforeCancel=()->{
            assertEquals("HALTED",gate());
            assertEquals("STOPPED",sessions.get(1,10,session).get("status"));
            assertEquals("CANCEL_REQUESTED",order());
            assertEquals("REVOKED",jdbc.queryForObject("SELECT status FROM quant_live_order_token",String.class));
        };
        assertEquals("STOPPED",stop());
        assertEquals("STOPPED",stop());
        assertEquals("CANCELED",order());
        assertEquals(0,orders.openCount("policy"));
        assertEquals(1,client.cancels.get());
        assertEquals(1,client.reads.get());
        assertTrue(sessions.alerts(1,10,session).isEmpty());
    }

    @Test void uncertainCancelStaysReservedUntilReadOnlyConfirmation(){
        client.cancelTimeout=true;
        client.queryTimeout=true;
        assertEquals("STOPPED_PENDING_ORDERS",stop());
        assertEquals("HALTED",gate());
        assertEquals("CANCEL_UNKNOWN",order());
        assertEquals(1,orders.accountOpenCount());
        assertFalse(policies.arm("policy"));
        assertEquals("STOPPED_PENDING_ORDERS",stop());
        assertEquals("OPEN",sessions.alerts(1,10,session).getFirst().get("status"));
        assertFalse(policies.audits(1,10,"policy").toString().contains("private-response"));
        client.queryTimeout=false;
        client.state="live";
        orders.reconcilePolicy(1,10,"policy");
        orders.cancelExpired();
        assertEquals("HALTED_PENDING_ORDERS",orders.emergencyStop(1,10,"policy",new LiveControlStopRequest("again")));
        assertEquals("CANCEL_UNKNOWN",order());
        assertEquals(1,client.cancels.get());
        client.state="canceled";
        orders.refresh(1,10,"order");
        assertEquals(0,orders.accountOpenCount());
        assertTrue(policies.arm("policy"));
        assertEquals(1,client.cancels.get());
    }

    @Test void acknowledgedCancelWithLiveQueryIsNotFinalOrRetryable(){
        client.state="live";
        assertEquals("HALTED_PENDING_ORDERS",orders.emergencyStop(1,10,"policy",new LiveControlStopRequest("halt")));
        assertEquals("STOPPED",sessions.get(1,10,session).get("status"));
        assertEquals("CANCEL_REQUESTED",order());
        orders.cancelExpired();
        assertEquals(1,client.cancels.get());
        assertEquals(1,orders.openCount("policy"));
    }

    @Test void timeoutJobCannotResendAfterAnAmbiguousResponse(){
        client.cancelTimeout=true;
        client.state="live";
        orders.cancelExpired();
        orders.cancelExpired();
        assertEquals("RISK_STOPPED",sessions.get(1,10,session).get("status"));
        assertEquals("HALTED",gate());
        assertEquals("CANCEL_UNKNOWN",order());
        assertEquals(1,client.cancels.get());
        assertEquals(1,sessions.alerts(1,10,session).size());
    }

    @Test void wrongOrderResponseDoesNotClearLedger(){
        client.returnedId="unrelated";
        assertEquals("STOPPED_PENDING_ORDERS",stop());
        assertEquals(1,orders.openCount("policy"));
        assertEquals("HALTED",gate());
    }

    @Test void missingIdentityOrRegressingFillsCannotConfirmCancellation(){
        client.returnedId="";
        assertEquals("STOPPED_PENDING_ORDERS",stop());
        client.returnedId="client";
        jdbc.update("UPDATE quant_live_exchange_order SET filled_amount=0.4 WHERE id='order'");
        assertThrows(IllegalStateException.class,()->orders.refresh(1,10,"order"));
        assertEquals("CANCEL_REQUESTED",order());
        assertEquals(0,new BigDecimal("0.4").compareTo((BigDecimal)ledger.get(1,10,"order").get("filledAmount")));
    }

    @Test void lateTimeoutFailureCannotHaltReplacementSession(){
        client.queryTimeout=true;
        client.beforeQuery=()->{
            jdbc.update("UPDATE quant_live_exchange_order SET status='CANCELED' WHERE id='order'");
            assertTrue(sessions.stop(session,"STOPPED","operator"));
            start();
        };
        orders.cancelExpired();
        assertNotEquals(session,sessions.active(1,10,"policy").get("id"));
        assertEquals("ARMED_OFFLINE",gate());
        assertEquals(1,client.cancels.get());
    }

    @Test void unresolvedManualTimeoutHaltsWithoutAnAutomationSession(){
        assertTrue(sessions.stop(session,"STOPPED","done"));
        client.cancelTimeout=true;
        client.queryTimeout=true;
        orders.cancelExpired();
        assertEquals("HALTED",gate());
        assertEquals("CANCEL_UNKNOWN",order());
        assertEquals(1,client.cancels.get());
        assertTrue(policies.audits(1,10,"policy").stream().anyMatch(a->"STOP_ORDERS_PENDING".equals(a.get("eventType"))));
    }

    @Test void lateLiveQueryCannotReopenAnAlreadySettledOrder(){
        client.state="live";
        client.beforeQuery=()->jdbc.update("UPDATE quant_live_exchange_order SET status='CANCELED' WHERE id='order'");
        assertEquals("STOPPED",stop());
        assertEquals("CANCELED",order());
        assertEquals(0,orders.openCount("policy"));
    }

    @Test void unknownSubmissionIsQueriedBeforeAConfirmedLiveOrderIsCanceled(){
        jdbc.update("UPDATE quant_live_exchange_order SET status='SUBMIT_UNKNOWN' WHERE id='order'");
        client.state="live";
        client.beforeCancel=()->{
            assertEquals(1,client.reads.get());
            client.state="canceled";
        };
        assertEquals("STOPPED",stop());
        assertEquals(2,client.reads.get());
        assertEquals(1,client.cancels.get());
        assertEquals("CANCELED",order());
    }

    @Test void disabledExecutionStopsLocallyWithoutSendingRequests(){
        props.setLiveExecutionEnabled(false);
        assertEquals("STOPPED_PENDING_ORDERS",stop());
        assertEquals("HALTED",gate());
        assertEquals("LIVE",order());
        assertEquals(0,client.cancels.get()+client.reads.get());
    }

    @Test void concurrentStopsClaimOnlyOneCancel() throws Exception {
        try(var pool=Executors.newFixedThreadPool(2)){
            var start=new CountDownLatch(1);
            Callable<String> call=()->{start.await();return stop();};
            var results=List.of(pool.submit(call),pool.submit(call));
            start.countDown();
            for(var result:results)assertTrue(result.get(10,TimeUnit.SECONDS).startsWith("STOPPED"));
        }
        assertEquals(1,client.cancels.get());
        assertEquals("CANCELED",order());
        assertEquals("HALTED",gate());
    }
}
