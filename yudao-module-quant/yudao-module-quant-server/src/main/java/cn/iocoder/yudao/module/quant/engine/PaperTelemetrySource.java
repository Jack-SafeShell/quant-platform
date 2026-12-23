package cn.iocoder.yudao.module.quant.engine;

import cn.iocoder.yudao.module.quant.model.PaperOrder;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/** Read-only paper execution observations, independent of engine storage format. */
public interface PaperTelemetrySource {
    Map<String, Object> read(Path work, double initialBalance);
    OrderRead readOrders(Path work);

    record OrderRead(boolean available, List<PaperOrder> orders, String error) {}
}
