
UPDATE public.listings SET image_urls = ARRAY[
  'https://images.unsplash.com/photo-1601593768799-76ce7d5eaadf?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1596273312170-83a3a3d3a05e?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500595046743-cd271d694d30?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1601472544620-b06636a9ac91?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1574323347407-f5e1c5a1ec21?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1622542796254-5b9c46ab0d2f?w=1200&auto=format&fit=crop&q=80'
] WHERE lower(title) LIKE '%maïs%' OR lower(title) LIKE '%mais%' OR lower(title) LIKE '%maise%';

UPDATE public.listings SET image_urls = ARRAY[
  'https://images.unsplash.com/photo-1620812097822-e5c98e9d90dc?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1601058272261-6c8f9e778a91?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1594282486552-05b4d80fbb9f?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1584967918708-2701e56d1c15?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1585155770447-2f66e2a397b5?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1610725664285-7c57e6eeac3f?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=1200&auto=format&fit=crop&q=80'
] WHERE lower(title) LIKE '%soja%';

UPDATE public.listings SET image_urls = ARRAY[
  'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1550459389-1b9d8ec1c0d6?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1568347355280-d33fdf77d42a?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1594736797933-d0201ba2fe65?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1594489573221-cf1c5ac6df22?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1626016570789-e29d150fd48b?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1626197031507-c17099753214?w=1200&auto=format&fit=crop&q=80'
] WHERE lower(title) LIKE '%riz%';

UPDATE public.listings SET image_urls = ARRAY[
  'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1615485500704-8e990f9900f7?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1610348725531-843dff563e2c?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1518843875459-f738682238a6?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1573246123716-6b1782bfc499?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1615486511484-92e172cc4fe0?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1596591868231-05e908752cc9?w=1200&auto=format&fit=crop&q=80'
] WHERE lower(title) LIKE '%manioc%';

UPDATE public.listings SET image_urls = ARRAY[
  'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1546470427-e26264be0b0d?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1524593166156-312f362cada0?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1607305387299-a3d9611cd469?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1582284540020-8acbe03f4924?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1561136594-7f68413baa99?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=1200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1592841200221-a6898f307baa?w=1200&auto=format&fit=crop&q=80'
] WHERE lower(title) LIKE '%tomate%';
