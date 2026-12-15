-- IMP-007.5: fixtures sintéticos; NO ejecutar manualmente.
-- Consumir únicamente desde el helper protegido de IMP-007.6,
-- en una conexión verificada a tienda_test y dentro de su transacción.
-- No incluye limpieza, DDL, USE ni control de transacciones.
INSERT INTO tienda_test.productos (id, nombre, precio, stock) VALUES
    (1, 'Teclado', 25000, 10),
    (2, 'Mouse', 15000, 1),
    (3, 'Monitor', 150000, 0),
    (4, 'Notebook', 600000, 5),
    (5, 'Producto límite monetario', 9999999, 100),
    (6, 'Producto precio mínimo', 1, 100000);
