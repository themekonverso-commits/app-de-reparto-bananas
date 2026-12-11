"use client";

import { useUser } from "@clerk/nextjs";
import { CircleCheck, Copy, EllipsisVertical, Pencil, Plus, Trash2, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { deleteRoute, duplicateRoute, openRoute } from "@/lib/routeActions";
import { groupRoutes, shortDay, useRoutes, type SavedRoute } from "@/lib/routes";

/**
 * Menú lateral (botón hamburguesa): la cuenta, las rutas guardadas por fecha y «Crea una ruta».
 */
export default function RoutesDrawer({ onClose, onCreate }: { onClose(): void; onCreate(): void }) {
  const routes = useRoutes((s) => s.routes);
  const currentId = useRoutes((s) => s.currentId);
  const [now] = useState(() => new Date());
  const groups = groupRoutes(routes, now);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex bg-black/40" onClick={onClose}>
      <nav
        aria-label="Rutas"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[86%] max-w-sm flex-col bg-white shadow-2xl pt-[env(safe-area-inset-top)] pb-[max(env(safe-area-inset-bottom),0.75rem)]"
      >
        <div className="flex items-start justify-between px-4 pt-3">
          <Account />
          <button onClick={onClose} aria-label="Cerrar menú" className="rounded-full p-2 text-neutral-600 hover:bg-neutral-100">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto border-t border-neutral-100 pb-3">
          {groups.map((g) => (
            <section key={g.title} className="pt-3">
              <h3 className="px-4 pb-1 text-xs font-medium text-neutral-500 first-letter:uppercase">{g.title}</h3>
              <ul>
                {g.routes.map((r) => (
                  <RouteRow
                    key={r.id}
                    route={r}
                    current={r.id === currentId}
                    onOpen={() => {
                      openRoute(r.id);
                      onClose();
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="px-4 pt-2">
          <button onClick={onCreate} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-white">
            <Plus className="h-5 w-5" aria-hidden /> Crea una ruta
          </button>
        </div>
      </nav>
    </div>
  );
}

function Account() {
  const { isLoaded, user } = useUser();
  if (!isLoaded || !user)
    return (
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand-dark">
          <UserRound className="h-6 w-6" aria-hidden />
        </span>
        <p className="font-semibold">RutaVoz</p>
      </div>
    );
  return (
    <div className="flex min-w-0 items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- foto de la cuenta servida por Clerk */}
      <img src={user.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-full bg-neutral-100 object-cover" />
      <div className="min-w-0">
        <p className="truncate font-semibold">{user.fullName || user.username || "Mi cuenta"}</p>
        <p className="truncate text-sm text-neutral-500">{user.primaryEmailAddress?.emailAddress}</p>
      </div>
    </div>
  );
}

function RouteRow({ route, current, onOpen }: { route: SavedRoute; current: boolean; onOpen(): void }) {
  const [menu, setMenu] = useState(false);
  const rename = useRoutes((s) => s.rename);
  const pending = route.data.stops.filter((s) => !s.done).length;

  return (
    <li className={`relative flex items-center ${current ? "bg-brand-soft/60" : ""}`}>
      <button onClick={onOpen} aria-current={current ? "true" : undefined} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left">
        <span className={`w-14 shrink-0 text-sm ${current ? "text-brand-dark" : "text-neutral-500"}`}>{shortDay(route.date)}</span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-medium ${current ? "text-brand-dark" : ""}`}>{route.name}</span>
          <span className="block text-xs text-neutral-500">
            {route.data.stops.length === 0 ? "Sin paradas" : `${route.data.stops.length} paradas${pending && !route.completedAt ? ` · ${pending} pendientes` : ""}`}
          </span>
        </span>
        {route.completedAt && <CircleCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Completada" />}
      </button>
      <button onClick={() => setMenu((m) => !m)} aria-label={`Opciones de ${route.name}`} aria-expanded={menu} className="p-3 text-neutral-500">
        <EllipsisVertical className="h-5 w-5" aria-hidden />
      </button>
      {menu && (
        <div className="absolute right-3 top-full z-10 w-44 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
          <MenuItem
            icon={<Pencil className="h-4 w-4" aria-hidden />}
            onClick={() => {
              setMenu(false);
              const name = prompt("Nombre de la ruta", route.name);
              if (name) rename(route.id, name);
            }}
          >
            Renombrar
          </MenuItem>
          <MenuItem
            icon={<Copy className="h-4 w-4" aria-hidden />}
            onClick={() => {
              setMenu(false);
              duplicateRoute(route.id);
            }}
          >
            Duplicar (hoy)
          </MenuItem>
          <MenuItem
            danger
            icon={<Trash2 className="h-4 w-4" aria-hidden />}
            onClick={() => {
              setMenu(false);
              if (confirm(`¿Borrar la ruta «${route.name}»? No se puede deshacer.`)) deleteRoute(route.id);
            }}
          >
            Eliminar
          </MenuItem>
        </div>
      )}
    </li>
  );
}

function MenuItem({ icon, children, onClick, danger = false }: { icon: React.ReactNode; children: React.ReactNode; onClick(): void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium hover:bg-neutral-50 ${danger ? "text-red-700" : ""}`}>
      {icon}
      {children}
    </button>
  );
}
