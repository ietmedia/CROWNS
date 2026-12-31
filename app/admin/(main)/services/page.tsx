import { getServices } from "@/actions/services";
import { getActiveStaff } from "@/actions/admin";
import ServicesManager from "@/components/admin/ServicesManager";

export default async function ServicesPage() {
  const [{ data: services }, staff] = await Promise.all([
    getServices(),
    getActiveStaff(),
  ]);

  return (
    <div className="max-w-5xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-4xl text-text-primary mb-1">Services</h1>
          <p className="text-text-muted text-sm">{services.length} services total</p>
        </div>
      </div>

      <ServicesManager
        initialServices={services}
        staff={staff as { id: string; name: string }[]}
      />
    </div>
  );
}
