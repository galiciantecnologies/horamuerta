# HoraMuerta

Aplicación web para transportistas autónomos: pulsas **LLEGO** al llegar a cargar o descargar y **SALGO** al irte. A fin de mes ves un **informe por cliente** con las horas de espera y lo que valen en euros.

Proyecto del Hackatón IA PRO de Revolutia (diciembre de 2026) · Antonio Parada González · Laboratorio de Soluciones de Software para Empresas.

## Qué hace
- Entrar con correo y contraseña.
- Registrar esperas con dos botones (LLEGO / SALGO).
- Corregir o borrar una espera si se olvidó pulsar.
- Informe mensual por cliente (horas, horas cobrables y euros), imprimible o en PDF.
- Ajustes: precio por hora (40 €/h por defecto) y minutos que no se cobran (60 por defecto).

## Seguridad
- Las claves no están en el código: se leen de variables de entorno (`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).
- La base de datos (Supabase) usa RLS: cada usuario solo puede ver y cambiar sus propias esperas.
- El SQL de las tablas y reglas está en `supabase/esquema.sql`.

## Herramientas
- [Vite](https://vite.dev) + JavaScript, sin frameworks.
- [Supabase](https://supabase.com) (base de datos y login).
- [Vercel](https://vercel.com) (publicación).

## Probar en local
1. Copia `.env.example` como `.env` y pon tus datos de Supabase.
2. `npm install`
3. `npm run dev`
