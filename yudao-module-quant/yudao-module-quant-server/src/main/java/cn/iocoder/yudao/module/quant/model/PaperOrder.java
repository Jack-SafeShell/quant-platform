package cn.iocoder.yudao.module.quant.model;

import java.math.BigDecimal;

/** Validated paper order facts returned by an engine adapter. */
public record PaperOrder(String sourceOrderId, String tradeId, String pair, String side,
                         String orderType, String status, BigDecimal price, BigDecimal amount,
                         BigDecimal filled, BigDecimal cost, String sourceCreatedAt,
                         String sourceUpdatedAt) {}
