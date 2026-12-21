import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/errors'
import { pluralize } from '@/lib/utils'
import { LIST_NAME_MAX, type ListFormInput, type ListFormValues, listFormSchema } from '@/lib/validation'
import { type ListSummary, useCreateList, useDeleteList, useRenameList } from './api'

type DialogState =
  | { type: 'create' }
  | { type: 'rename'; list: ListSummary }
  | { type: 'delete'; list: ListSummary }
  | null

type ListDialogsContextValue = {
  openCreate: () => void
  openRename: (list: ListSummary) => void
  openDelete: (list: ListSummary) => void
}

const ListDialogsContext = React.createContext<ListDialogsContextValue | undefined>(undefined)

export function useListDialogs() {
  const ctx = React.useContext(ListDialogsContext)
  if (!ctx) throw new Error('useListDialogs must be used inside <ListDialogsProvider>')
  return ctx
}

export function ListDialogsProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<DialogState>(null)
  const close = React.useCallback(() => setState(null), [])

  const value = React.useMemo<ListDialogsContextValue>(
    () => ({
      openCreate: () => setState({ type: 'create' }),
      openRename: (list) => setState({ type: 'rename', list }),
      openDelete: (list) => setState({ type: 'delete', list }),
    }),
    [],
  )

  return (
    <ListDialogsContext.Provider value={value}>
      {children}
      <ListFormDialog
        open={state?.type === 'create' || state?.type === 'rename'}
        list={state?.type === 'rename' ? state.list : undefined}
        onClose={close}
      />
      <DeleteListDialog list={state?.type === 'delete' ? state.list : undefined} onClose={close} />
    </ListDialogsContext.Provider>
  )
}

function ListFormDialog({ open, list, onClose }: { open: boolean; list?: ListSummary; onClose: () => void }) {
  const navigate = useNavigate()
  const createList = useCreateList()
  const renameList = useRenameList()
  const isRename = Boolean(list)
  const pending = createList.isPending || renameList.isPending

  const form = useForm<ListFormInput, unknown, ListFormValues>({
    resolver: zodResolver(listFormSchema),
    defaultValues: { name: '' },
  })

  React.useEffect(() => {
    if (open) form.reset({ name: list?.name ?? '' })
  }, [open, list, form])

  const onSubmit = form.handleSubmit(async ({ name }) => {
    try {
      if (list) {
        if (name !== list.name) await renameList.mutateAsync({ id: list.id, name })
        toast.success('List renamed')
        onClose()
      } else {
        const created = await createList.mutateAsync(name)
        toast.success(`“${created.name}” created`)
        onClose()
        navigate(`/lists/${created.id}`)
      }
    } catch (error) {
      form.setError('name', { message: getErrorMessage(error, 'We couldn’t save that list. Please try again.') })
    }
  })

  const nameValue = useWatch({ control: form.control, name: 'name' }) ?? ''

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isRename ? 'Rename list' : 'Create a new list'}</DialogTitle>
          <DialogDescription>
            {isRename ? 'Give this list a clearer name.' : 'Lists keep related tasks together — like “Work” or “Groceries”.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-5">
          <FormField
            id="list-name"
            label="List name"
            error={form.formState.errors.name?.message}
            labelAside={
              <span className="text-xs tabular-nums text-muted-foreground" aria-hidden="true">
                {nameValue.length}/{LIST_NAME_MAX}
              </span>
            }
          >
            {(aria) => (
              <Input
                {...aria}
                {...form.register('name')}
                autoFocus
                autoComplete="off"
                maxLength={LIST_NAME_MAX + 20}
                placeholder="e.g. Work & Projects"
              />
            )}
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {isRename ? 'Save name' : 'Create list'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteListDialog({ list, onClose }: { list?: ListSummary; onClose: () => void }) {
  const navigate = useNavigate()
  const location = useLocation()
  const deleteList = useDeleteList()
  const taskCount = list ? list.open_count + list.completed_count : 0

  const onConfirm = async (e: React.MouseEvent) => {
    e.preventDefault()
    if (!list) return
    try {
      await deleteList.mutateAsync(list.id)
      toast.success(`“${list.name}” deleted`)
      if (location.pathname === `/lists/${list.id}`) navigate('/lists', { replace: true })
      onClose()
    } catch (error) {
      toast.error(getErrorMessage(error, 'We couldn’t delete that list. Please try again.'))
    }
  }

  return (
    <AlertDialog open={Boolean(list)} onOpenChange={(o) => !o && !deleteList.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{list?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {taskCount > 0 ? (
              <>
                This will permanently delete the list and its <strong className="font-semibold text-foreground">{pluralize(taskCount, 'task')}</strong>. This can’t be undone.
              </>
            ) : (
              'This list is empty. Deleting it can’t be undone.'
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteList.isPending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} loading={deleteList.isPending}>
            Delete list
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
