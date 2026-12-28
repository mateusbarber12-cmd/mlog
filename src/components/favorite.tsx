import { setFavorite } from "@/lib/service-actions";
import { ActionForm } from "./action-form";

export const FavoriteButton = ({ id, on, name }: { id: string; on: boolean; name: string }) => <ActionForm action={setFavorite} button={on ? "Tirar dos favoritos" : "Salvar nos favoritos"} tone="btn-line" className="hidden"><input type="hidden" name="professional_id" value={id} /><input type="hidden" name="on" value={String(!on)} /><span className="sr-only">{name}</span></ActionForm>;
