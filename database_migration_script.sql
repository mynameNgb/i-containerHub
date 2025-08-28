-- Migration script to remove CARRIER_ADMIN and update to PLATFORM_ADMIN
-- Step 1: Update all RLS policies that reference CARRIER_ADMIN

-- Drop policies that specifically check for CARRIER_ADMIN
DROP POLICY IF EXISTS "Carrier admins can manage rules of their organization" ON auto_approval_rules;
DROP POLICY IF EXISTS "Allow anon user to create profiles" ON profiles;
DROP POLICY IF EXISTS "export_bookings_update_policy" ON export_bookings;
DROP POLICY IF EXISTS "Shipping lines can view relevant import containers" ON import_containers;

-- Recreate policies with PLATFORM_ADMIN
CREATE POLICY "Platform admins can manage rules of their organization" ON auto_approval_rules
    FOR ALL USING (
        organization_id IN (
            SELECT profiles.organization_id
            FROM profiles
            WHERE profiles.id = auth.uid() AND profiles.role = 'PLATFORM_ADMIN'::user_role
        )
    );

CREATE POLICY "Allow anon user to create profiles" ON profiles
    FOR INSERT TO anon
    WITH CHECK (
        full_name IS NOT NULL AND 
        role = ANY(ARRAY['DISPATCHER'::user_role, 'PLATFORM_ADMIN'::user_role])
    );

CREATE POLICY "export_bookings_update_policy" ON export_bookings
    FOR UPDATE USING (
        (trucking_company_org_id = (
            SELECT profiles.organization_id
            FROM profiles
            WHERE profiles.id = auth.uid()
        )) OR (
            (shipping_line_org_id = (
                SELECT profiles.organization_id
                FROM profiles
                WHERE profiles.id = auth.uid()
            )) AND (
                EXISTS (
                    SELECT 1
                    FROM profiles
                    WHERE profiles.id = auth.uid() AND profiles.role = 'PLATFORM_ADMIN'::user_role
                )
            )
        )
    );

CREATE POLICY "Shipping lines can view relevant import containers" ON import_containers
    FOR SELECT USING (
        (shipping_line_org_id = get_current_org_id()) AND 
        (get_current_user_role() = 'PLATFORM_ADMIN'::user_role)
    );

-- Step 2: Update functions that reference CARRIER_ADMIN
-- We'll need to check and update these functions separately

-- Step 3: After all policies and functions are updated, modify the enum
-- This will be done in a separate transaction