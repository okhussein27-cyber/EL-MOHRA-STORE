-- Debo Store - SAMPLE DATA ONLY.
-- These six products are demo rows used to show the layout. They are NOT a real
-- catalog and the prices are placeholders. Safe to skip entirely: the store works
-- with an empty products table, and real products are added from the admin panel.

INSERT INTO products(name, category, price, old_price, size, description, in_stock) VALUES
 ('روز عود', 'عطور', 950, 1200, '100 مل', 'ورد دمشقي مع عود دافئ. ثبات طويل ورائحة تفضل معاك طول اليوم.', 1),
 ('فانيليا مسك', 'عطور', 620, 750, '50 مل', 'فانيليا ناعمة ومسك أبيض. هادي ومناسب للاستخدام اليومي.', 1),
 ('بحر وخشب', 'عطور', 780, NULL, '100 مل', 'حمضيات منعشة تنتهي بخشب نظيف. للصيف والمناسبات الخفيفة.', 1),
 ('شامبو الأرجان', 'شامبو', 240, 290, '400 مل', 'زيت أرجان لترطيب الشعر الجاف وتقليل التقصف.', 1),
 ('ماسك جوز الهند', 'شعر', 190, NULL, '250 مل', 'ماسك مغذي يتحط 15 دقيقة قبل الاستحمام.', 1),
 ('كريم الشيا للجسم', 'عناية', 210, 260, '200 مل', 'ترطيب عميق وملمس ناعم للبشرة الجافة.', 1);
