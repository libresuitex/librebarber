alter table uc.shop_images drop constraint shop_images_kind_check;
alter table uc.shop_images add constraint shop_images_kind_check
 check (kind in ('hero','logo') or kind like 'portrait:%' or kind like 'service:%');
