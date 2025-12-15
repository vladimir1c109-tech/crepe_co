-- ============================================
-- BASE DE DATOS CREPE & CO.
-- ============================================

CREATE DATABASE IF NOT EXISTS crepe_co;
USE crepe_co;

-- TABLA: CATEGORIAS
CREATE TABLE categorias (
    id_categoria INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- TABLA: PRODUCTOS
CREATE TABLE productos (
    id_producto INT AUTO_INCREMENT PRIMARY KEY,
    id_categoria INT NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    descripcion TEXT,
    precio DECIMAL(10, 2) NOT NULL,
    stock INT DEFAULT 0,
    imagen_url VARCHAR(255),
    activo BOOLEAN DEFAULT TRUE,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_categoria) REFERENCES categorias(id_categoria) ON DELETE CASCADE
);

-- TABLA: CLIENTES
CREATE TABLE clientes (
    id_cliente INT AUTO_INCREMENT PRIMARY KEY,
    nombre_completo VARCHAR(200) NOT NULL,
    telefono VARCHAR(20),
    email VARCHAR(150),
    direccion TEXT,
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- TABLA: PEDIDOS
CREATE TABLE pedidos (
    id_pedido INT AUTO_INCREMENT PRIMARY KEY,
    id_cliente INT NOT NULL,
    total DECIMAL(10, 2) NOT NULL,
    metodo_pago ENUM('Tarjeta', 'Efectivo') NOT NULL,
    estado ENUM('Pendiente', 'En Preparación', 'Enviado', 'Entregado', 'Cancelado') DEFAULT 'Pendiente',
    fecha_pedido TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notas TEXT,
    FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente) ON DELETE CASCADE
);

-- TABLA: DETALLE_PEDIDO
CREATE TABLE detalle_pedido (
    id_detalle INT AUTO_INCREMENT PRIMARY KEY,
    id_pedido INT NOT NULL,
    id_producto INT NOT NULL,
    cantidad INT NOT NULL,
    precio_unitario DECIMAL(10, 2) NOT NULL,
    subtotal DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (id_pedido) REFERENCES pedidos(id_pedido) ON DELETE CASCADE,
    FOREIGN KEY (id_producto) REFERENCES productos(id_producto) ON DELETE CASCADE
);

-- TABLA: INVENTARIO_LOG (historial de movimientos)
CREATE TABLE inventario_log (
    id_log INT AUTO_INCREMENT PRIMARY KEY,
    id_producto INT NOT NULL,
    cantidad_anterior INT NOT NULL,
    cantidad_nueva INT NOT NULL,
    tipo_movimiento ENUM('Entrada', 'Salida', 'Ajuste') NOT NULL,
    motivo VARCHAR(255),
    fecha_movimiento TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_producto) REFERENCES productos(id_producto) ON DELETE CASCADE
);

-- ============================================
-- DATOS DE EJEMPLO
-- ============================================

-- Insertar categorías
INSERT INTO categorias (nombre, descripcion) VALUES
('Bebidas Calientes', 'Cafés, tés y bebidas calientes'),
('Bebidas Frías', 'Bebidas heladas y refrescantes'),
('Crepas & Waffles', 'Crepas y waffles dulces y salados'),
('Postres', 'Postres variados y deliciosos');

-- Insertar productos (ejemplos)
INSERT INTO productos (id_categoria, nombre, descripcion, precio, stock, imagen_url) VALUES
-- Bebidas Calientes
(1, 'Café Espresso', 'Un trago corto e intenso: sabor concentrado y aroma profundo.', 35.00, 100, 'CALIENTE-1.jpg'),
(1, 'Té de su Elección', 'Selección de infusiones: manzanilla, menta o chai aromático.', 45.00, 80, 'CALIENTE-2.jpg'),
(1, 'Latte', 'Suave combinación de espresso y leche vaporizada, muy cremoso.', 35.00, 90, 'CALIENTE-3.jpg'),
(1, 'Mocha', 'Café con chocolate, dulce y perfecto para antojos golosos.', 100.00, 60, 'CALIENTE-4.jpg'),

-- Bebidas Frías
(2, 'Latte Frío', 'Espresso frío con leche y hielo, refrescante y cremoso.', 35.00, 75, 'FRIO-1.jpg'),
(2, 'Matcha', 'Té verde matcha batido, cremoso y con un ligero amargor.', 45.00, 50, 'FRIO-2.jpg'),
(2, 'Frappe Oreo', 'Batido con galleta Oreo, dulce y con trocitos crujientes.', 35.00, 70, 'FRIO-3.jpg'),

-- Crepas & Waffles
(3, 'Crepa de Nutella', 'Clásica con abundante Nutella y presentación irresistible.', 35.00, 85, 'CREPAS-1.jpg'),
(3, 'Waffle con Fresas', 'Crocante por fuera y suave por dentro con fresas frescas.', 35.00, 65, 'CREPAS-2.jpg'),

-- Postres
(4, 'Macaruns', 'Pequeños, delicados y con variedad de rellenos frutales.', 35.00, 120, 'POSTRE-1.jpg'),
(4, 'Cheesecake', 'Suave y cremoso, con base crocante y salsa al gusto.', 45.00, 40, 'POSTRE-2.jpg');

-- ============================================
-- ÍNDICES PARA MEJORAR RENDIMIENTO
-- ============================================
CREATE INDEX idx_productos_categoria ON productos(id_categoria);
CREATE INDEX idx_pedidos_cliente ON pedidos(id_cliente);
CREATE INDEX idx_pedidos_fecha ON pedidos(fecha_pedido);
CREATE INDEX idx_detalle_pedido ON detalle_pedido(id_pedido);
CREATE INDEX idx_inventario_producto ON inventario_log(id_producto);