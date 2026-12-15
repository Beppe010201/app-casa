import { fieldDefinitionsRepo } from '@/data/fieldDefinitionsRepo.ts'
import { listItemsRepo } from '@/data/listItemsRepo.ts'
import { listsRepo } from '@/data/listsRepo.ts'
import type { ListTemplatePayload } from '@/lib/templates/listTemplate.ts'
import { itemsFromTemplate } from '@/lib/templates/listTemplate.ts'
import type { ShoppingCategory, ShoppingList } from '@/data/types.ts'

interface ListFromTemplateInput {
  householdId: string
  name: string
  templateId: string
  content: ListTemplatePayload
  categories: readonly ShoppingCategory[]
}

/**
 * "Nuova lista da modello": the list, then the fields of the template, then
 * all its items, one request each. If the fields or the items cannot be
 * saved, the list just made is deleted again (with its fields), so no "half"
 * list is left behind; the error is passed on.
 */
export async function createListFromTemplate(
  input: ListFromTemplateInput,
): Promise<ShoppingList> {
  const list = await listsRepo.create({
    householdId: input.householdId,
    name: input.name,
    templateId: input.templateId,
    position: 0,
  })
  try {
    await fieldDefinitionsRepo.createMany(
      input.content.fields.map((spec, position) => ({
        householdId: input.householdId,
        owner: { listId: list.id },
        spec,
        position,
      })),
    )
    await listItemsRepo.addMany(
      itemsFromTemplate(input.content, input.categories).map((item) => ({
        ...item,
        householdId: input.householdId,
        listId: list.id,
      })),
    )
  } catch (caught) {
    // Best effort: if this fails too, a list is left (it can be deleted)
    await listsRepo.remove(list.id).catch(() => undefined)
    throw caught
  }
  return list
}
