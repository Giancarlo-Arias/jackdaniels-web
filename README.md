# Jack Daniel's · Web 3D

![Jack Daniel's en Web 3D](src/assets/brand/portada.jpg)

Sitio web de concepto con las botellas de Jack Daniel's en 3D, girando en tiempo real en el navegador.

> **Proyecto no oficial.** No está afiliado ni respaldado por Jack Daniel's ni por Brown-Forman. La marca, los nombres y el diseño de las etiquetas pertenecen a sus dueños. Es una muestra de diseño, sin venta de productos, para mayores de 18 años. Bebe con responsabilidad.

## Qué tiene

- Ocho sabores, cada uno con su ficha y su color de fondo.
- Botellas 3D con vidrio y líquido que se mueve, hechas con three.js (WebGPU, con respaldo en WebGL2).
- Carrusel en la portada y transiciones suaves entre páginas.
- Animaciones al hacer scroll y fondos en movimiento.
- Diseño adaptable a teléfono, portátil y pantallas 2K y 4K.
- Fuentes y recursos dentro del proyecto, sin CDN.

## Tecnologías

[Astro](https://astro.build) · [React](https://react.dev) · [three.js](https://threejs.org) con [React Three Fiber](https://r3f.docs.pmnd.rs) · [GSAP](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) · [Tailwind CSS](https://tailwindcss.com) · TypeScript

Los modelos 3D se hicieron en Blender.

## Cómo correrlo

Necesitas [Node.js](https://nodejs.org) 22.12 o superior y [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

El sitio queda en `http://localhost:4321`.

Para generar la versión final y verla:

```bash
pnpm build
pnpm preview
```

## Estructura

```text
src/
  assets/       fuentes, modelos 3D, imágenes
  components/   secciones del sitio y botellas 3D
  content/      datos de los sabores
  layouts/      plantilla base
  pages/        inicio, sabores, historia y 404
  scripts/      animaciones
  styles/       estilos globales
```

## Publicarlo

`pnpm build` deja el sitio en `dist/`. Antes de publicarlo:

- La dirección publicada está en `site`, dentro de `astro.config.ts`. Cámbiala si usas otro dominio, para que la miniatura se vea al compartir el enlace.
- El sitio tiene `noindex` para que no aparezca en buscadores.

## Créditos

- Iluminación: `studio_small_08` de [Poly Haven](https://polyhaven.com) (CC0).
- Tipografías: Big Shoulders Display e Instrument Sans (SIL Open Font License).
