import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Button, Container, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { count, type ToDo } from "../lib/to-do"
import { call } from "../lib/call"

// Above the list of orders, the page Medusa opens after signing in: what waits, and the way there (CM-059).
// Without an answer it shows nothing: the list works on its own.
// src/migration-scripts/guidance-first.ts puts it at the top, by its id.
const ToDoBanner = () => {
  const [todo, setTodo] = useState<ToDo | null>(null)
  useEffect(() => { call<ToDo>("/admin/to-do").then(setTodo).catch(() => setTodo(null)) }, [])
  if (!todo) return null
  const waiting = count(todo)
  return (
    <Container className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
      <Text role="status">{waiting === 0 ? "Nothing waits for you here." : waiting === 1 ? "One thing waits for you." : `${waiting} things wait for you.`}</Text>
      <Button size="small" variant={waiting ? "primary" : "secondary"} asChild><Link to="/to-do">Open To do</Link></Button>
    </Container>
  )
}

export const config = defineWidgetConfig({ id: "cetech-to-do-banner", zone: "order.list" })
export default ToDoBanner
