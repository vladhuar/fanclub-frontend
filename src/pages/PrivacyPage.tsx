import { club } from '../club'
import { useSeo } from '../lib/seo'

/** Política de privacidad pública, requerida por Google OAuth. */
export function PrivacyPage() {
  useSeo({
    title: 'Política de privacidad — JMV Fans',
    description: 'Cómo JMV Fans recopila, usa y protege tus datos, incluido el inicio de sesión con Google.',
    path: '/privacidad',
  })

  const contact = (
    <a href={`mailto:${club.email}`} className="font-bold text-brand hover:text-white">
      {club.email}
    </a>
  )

  return (
    <section className="grunge">
      <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-mute">
          <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
          Información legal
        </p>
        <h1 className="font-display text-[clamp(2.5rem,7vw,4.5rem)] uppercase leading-[.95]">
          Política de <span className="text-brand">privacidad</span>
        </h1>

        <div className="mt-10 space-y-8 text-mute">
          <p className="text-sm">Última actualización: 9 de diciembre de 2026.</p>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">
              1. Responsable del tratamiento
            </h2>
            <p>
              Este sitio es operado por el fan club JMV Fans. Para cualquier consulta sobre tus
              datos, puedes escribir a {contact}.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">
              2. Datos que recopilamos
            </h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Datos de cuenta: nombre de usuario, nombre, correo electrónico, teléfono
                (opcional), país y ciudad (opcionales) y foto de perfil.
              </li>
              <li>Contraseña: se almacena cifrada, nunca en texto plano.</li>
              <li>
                Actividad: publicaciones, comentarios, “me gusta”, firmas del libro y credenciales
                del club.
              </li>
              <li>
                Datos técnicos: dirección IP y fecha/hora, utilizados para seguridad y límites de
                peticiones.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">
              3. Inicio de sesión con Google
            </h2>
            <p>
              Si eliges “Continuar con Google”, recibimos tu nombre, correo electrónico y foto de
              perfil desde Google. No accedemos a Gmail, contactos ni otros datos, y no almacenamos
              tu contraseña de Google.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">4. Uso de los datos</h2>
            <p>
              Utilizamos los datos para crear y administrar tu cuenta, autenticarte, mostrar tu
              perfil y actividad, emitir credenciales, enviarte avisos internos y mantener la
              seguridad del sitio.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">
              5. Cookies y almacenamiento local
            </h2>
            <p>
              Guardamos tokens de sesión en el almacenamiento local de tu navegador para mantener tu
              sesión activa. No utilizamos cookies publicitarias.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">
              6. Con quién compartimos
            </h2>
            <p>
              No vendemos tus datos. Nos apoyamos en proveedores de infraestructura (alojamiento,
              base de datos, CDN y Google para el inicio de sesión) que procesan datos por nosotros.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">
              7. Conservación y tus derechos
            </h2>
            <p>
              Conservamos tus datos mientras tu cuenta esté activa. Puedes solicitar acceso,
              corrección o eliminación de tu cuenta escribiendo a {contact}.
            </p>
          </div>

          <div>
            <h2 className="mb-2 font-display text-2xl uppercase text-paper">8. Cambios</h2>
            <p>
              Podemos actualizar esta política; publicaremos la fecha de la última revisión en esta
              página.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
