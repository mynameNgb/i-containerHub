-- =====================================================
-- Script: Nâng cấp Schema cho Tính năng Bulk Container
-- Mục đích: Cập nhật bảng import_containers và export_bookings
-- Ngày tạo: 19-06-2025
-- =====================================================

-- Bước 1: Backup dữ liệu hiện tại (tùy chọn)
-- CREATE TABLE import_containers_backup AS SELECT * FROM public.import_containers;

-- Bước 2: Thêm cột mới container_numbers với kiểu TEXT[]
ALTER TABLE public.import_containers 
ADD COLUMN container_numbers TEXT[];

-- Bước 3: Migrate dữ liệu từ container_number sang container_numbers
-- Chuyển đổi từ TEXT đơn thành mảng TEXT
UPDATE public.import_containers 
SET container_numbers = ARRAY[container_number]
WHERE container_number IS NOT NULL AND container_number != '';

-- Bước 4: Kiểm tra dữ liệu sau khi migrate
-- SELECT id, container_number, container_numbers FROM public.import_containers LIMIT 10;

-- Bước 5: Xóa cột cũ container_number (chỉ chạy sau khi đã kiểm tra kỹ)
-- ALTER TABLE public.import_containers DROP COLUMN container_number;

-- Bước 6: Thêm comment cho cột mới
COMMENT ON COLUMN public.import_containers.container_numbers IS 'Mảng lưu danh sách các số container cho lệnh giao trả hàng loạt. Hỗ trợ tính năng bulk container input.';

-- Bước 7: Thêm constraint để đảm bảo mảng không rỗng
ALTER TABLE public.import_containers 
ADD CONSTRAINT check_container_numbers_not_empty 
CHECK (array_length(container_numbers, 1) > 0);

-- Bước 8: Tạo index cho hiệu suất tìm kiếm
CREATE INDEX IF NOT EXISTS idx_import_containers_container_numbers 
ON public.import_containers USING GIN (container_numbers);

-- =====================================================
-- Cập nhật bảng export_bookings cho tính năng ghép nối
-- =====================================================

-- Bước 9: Thêm cột liên kết đến lệnh giao trả được ghép cặp
ALTER TABLE public.export_bookings
ADD COLUMN paired_dropoff_order_id UUID REFERENCES public.import_containers(id) ON DELETE SET NULL;

-- Bước 10: Thêm cột lưu danh sách container được yêu cầu tái sử dụng
ALTER TABLE public.export_bookings
ADD COLUMN requested_container_numbers TEXT[];

-- Bước 11: Thêm comment cho các cột mới
COMMENT ON COLUMN public.export_bookings.paired_dropoff_order_id IS 'Liên kết đến Lệnh Giao Trả mà nó được ghép cặp ngay khi tạo. Hỗ trợ tính năng instant pairing.';
COMMENT ON COLUMN public.export_bookings.requested_container_numbers IS 'Danh sách các số container cụ thể được yêu cầu cho việc tái sử dụng trong street-turn.';

-- Bước 12: Tạo index cho hiệu suất
CREATE INDEX IF NOT EXISTS idx_export_bookings_paired_dropoff 
ON public.export_bookings (paired_dropoff_order_id) 
WHERE paired_dropoff_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_export_bookings_requested_containers 
ON public.export_bookings USING GIN (requested_container_numbers)
WHERE requested_container_numbers IS NOT NULL;

-- =====================================================
-- Tạo function helper cho validation và business logic
-- =====================================================

-- Function kiểm tra container number hợp lệ theo ISO 6346
CREATE OR REPLACE FUNCTION validate_container_number(container_num TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    -- Kiểm tra định dạng ISO 6346: 4 chữ cái + 6 số + 1 số kiểm tra
    RETURN container_num ~ '^[A-Z]{4}[0-9]{7}$';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function kiểm tra mảng container numbers
CREATE OR REPLACE FUNCTION validate_container_numbers_array(container_nums TEXT[])
RETURNS BOOLEAN AS $$
DECLARE
    container_num TEXT;
BEGIN
    -- Kiểm tra mảng không rỗng
    IF array_length(container_nums, 1) IS NULL OR array_length(container_nums, 1) = 0 THEN
        RETURN FALSE;
    END IF;
    
    -- Kiểm tra từng container number
    FOREACH container_num IN ARRAY container_nums
    LOOP
        IF NOT validate_container_number(container_num) THEN
            RETURN FALSE;
        END IF;
    END LOOP;
    
    -- Kiểm tra không có duplicate trong mảng
    IF array_length(container_nums, 1) != array_length(array(SELECT DISTINCT unnest(container_nums)), 1) THEN
        RETURN FALSE;
    END IF;
    
    RETURN TRUE;
 END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Thêm constraint validation cho container_numbers
ALTER TABLE public.import_containers 
ADD CONSTRAINT check_valid_container_numbers 
CHECK (validate_container_numbers_array(container_numbers));

-- =====================================================
-- Script hoàn thành
-- =====================================================

-- Để rollback (nếu cần):
-- DROP INDEX IF EXISTS idx_import_containers_container_numbers;
-- DROP INDEX IF EXISTS idx_export_bookings_paired_dropoff;
-- DROP INDEX IF EXISTS idx_export_bookings_requested_containers;
-- ALTER TABLE public.export_bookings DROP COLUMN IF EXISTS paired_dropoff_order_id;
-- ALTER TABLE public.export_bookings DROP COLUMN IF EXISTS requested_container_numbers;
-- ALTER TABLE public.import_containers DROP COLUMN IF EXISTS container_numbers;
-- DROP FUNCTION IF EXISTS validate_container_number(TEXT);
-- DROP FUNCTION IF EXISTS validate_container_numbers_array(TEXT[]);