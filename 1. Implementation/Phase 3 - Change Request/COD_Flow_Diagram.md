## Quy Trình Trạng Thái Lệnh Trả Rỗng COD

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE: Khởi tạo container\ntrong hệ thống
    
    state "AVAILABLE" as AVAILABLE
    state "AWAITING_COD_APPROVAL" as AWAITING_COD_APPROVAL
    state "APPROVED" as APPROVED
    state "PENDING_PAYMENT" as PENDING_PAYMENT
    state "PAID" as PAID
    state "PROCESSING_AT_DEPOT" as PROCESSING_AT_DEPOT
    state "COMPLETED" as COMPLETED
    
    %% Các trạng thái ngoại lệ
    state "DECLINED" as DECLINED
    state "OVERDUE_PAYMENT" as OVERDUE_PAYMENT
    state "PAYMENT_CANCELLED" as PAYMENT_CANCELLED

    AVAILABLE --> AWAITING_COD_APPROVAL: Dispatcher tạo\nyêu cầu COD
    
    AWAITING_COD_APPROVAL --> APPROVED: LTA Admin phê duyệt\n+ Xác định phí COD
    AWAITING_COD_APPROVAL --> DECLINED: LTA Admin từ chối\n+ Ghi lý do từ chối
    
    APPROVED --> PENDING_PAYMENT: Dispatcher xác nhận\nđã giao trả container
    APPROVED --> OVERDUE_PAYMENT: Quá 4 tiếng\nchưa giao trả
    
    PENDING_PAYMENT --> PAID: LTA Admin xác nhận\nthanh toán thành công
    PENDING_PAYMENT --> PAYMENT_CANCELLED: Hủy thanh toán\n+ Ghi chú lý do
    
    PAID --> PROCESSING_AT_DEPOT: Depot bắt đầu xử lý\n(Tích hợp e-Depot)
    
    PROCESSING_AT_DEPOT --> COMPLETED: Depot hoàn tất xử lý\n+ Ghi nhận timestamp
    
    DECLINED --> AVAILABLE: Rollback về\ntrạng thái ban đầu
    PAYMENT_CANCELLED --> AVAILABLE: Rollback về\ntrạng thái ban đầu
    COMPLETED --> [*]
    
    note right of AVAILABLE
        Trạng thái ban đầu:
        - Container có sẵn trong hệ thống
        - Sẵn sàng cho yêu cầu COD
        - Thông tin cơ bản đã được lưu
    end note

    note right of AWAITING_COD_APPROVAL
        Yêu cầu COD:
        - Ghi nhận thông tin yêu cầu
        - Địa điểm giao/nhận mới
        - Đính kèm tài liệu
    end note
    
    note right of APPROVED
        Phê duyệt:
        - Xác định phí COD
        - Tạo công nợ
        - Ghi audit log
    end note
    
    note right of PENDING_PAYMENT
        Chờ thanh toán:
        - Xác nhận đã giao container
        - Thời hạn thanh toán
        - Thông tin chuyển khoản
    end note
    
    note right of PAID
        Đã thanh toán:
        - Ghi nhận payment_confirmed_at
        - Cập nhật trạng thái công nợ
        - Gửi biên lai
    end note
    
    note right of PROCESSING_AT_DEPOT
        Xử lý tại Depot:
        - Vệ sinh container
        - Sửa chữa (nếu cần)
        - Cập nhật từ e-Depot
    end note
    
    note right of COMPLETED
        Hoàn tất:
        - Ghi nhận completed_at
        - Tổng kết chi phí
        - Đóng yêu cầu COD
    end note
```

## Giải Thích Quy Trình

### 1. Trạng Thái Ban Đầu (AVAILABLE)
- Container đã được tạo trong hệ thống
- Có đầy đủ thông tin cơ bản
- Sẵn sàng cho các yêu cầu xử lý

### 2. Chờ Phê Duyệt COD (AWAITING_COD_APPROVAL)
- Dispatcher tạo yêu cầu COD
- Cung cấp thông tin địa điểm mới
- Đính kèm tài liệu cần thiết

### 3. Phê Duyệt (APPROVED/DECLINED)
- LTA Admin xem xét yêu cầu
- Xác định và ghi nhận phí COD
- Có thể từ chối kèm lý do

### 3. Chờ Thanh Toán (PENDING_PAYMENT)
- Dispatcher xác nhận đã giao container
- Hệ thống tạo thông tin thanh toán
- Theo dõi thời hạn thanh toán

### 4. Thanh Toán (PAID)
- LTA Admin xác nhận thanh toán
- Cập nhật trạng thái công nợ
- Gửi biên lai thanh toán

### 5. Xử Lý Tại Depot (PROCESSING_AT_DEPOT)
- Depot tiếp nhận và xử lý container
- Tích hợp với hệ thống e-Depot
- Cập nhật tiến độ xử lý

### 6. Hoàn Tất (COMPLETED)
- Xác nhận hoàn tất xử lý
- Ghi nhận thời điểm hoàn thành
- Đóng yêu cầu COD

### Các Trạng Thái Ngoại Lệ

1. **DECLINED**
   - Từ chối yêu cầu COD
   - Ghi nhận lý do từ chối
   - Container về trạng thái ban đầu

2. **OVERDUE_PAYMENT**
   - Quá hạn thời gian thanh toán
   - Tự động cập nhật bởi cron job
   - Gửi thông báo nhắc nợ

3. **PAYMENT_CANCELLED**
   - Hủy thanh toán
   - Ghi nhận lý do hủy
   - Có thể yêu cầu lại

### Timestamps Quan Trọng

1. `created_at`: Thời điểm tạo yêu cầu
2. `approved_at`: Thời điểm phê duyệt
3. `delivery_confirmed_at`: Thời điểm xác nhận giao trả
4. `payment_confirmed_at`: Thời điểm xác nhận thanh toán
5. `depot_processing_started_at`: Thời điểm bắt đầu xử lý
6. `completed_at`: Thời điểm hoàn tất

### Audit Logging

Mỗi thay đổi trạng thái đều được ghi nhận vào audit log với:
- Thời điểm thay đổi
- User thực hiện
- Trạng thái cũ/mới
- Ghi chú bổ sung (nếu có)
