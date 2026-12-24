import { motion } from "motion/react";
import { type Catalog, topOf } from "@/catalog/model";
import type { ScopeDef } from "@/catalog/schema";
import { EntityList } from "./entity-detail";
import { Panel } from "./panel";

/** Nothing selected yet: the first level as a plain, centered list. */
export function ScopeOverview({ catalog, scope }: { catalog: Catalog; scope: ScopeDef }) {
  const roots = topOf(catalog, scope.id);
  return (
    <motion.div
      key={scope.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mx-auto flex max-w-3xl flex-col pt-[8vh]"
    >
      <Panel>
        {roots.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            No {scope.labels[0].toLowerCase()} yet. Add rows to the <code className="font-mono">{scope.levels[0]}</code>{" "}
            sheet of your Excel file.
          </p>
        ) : (
          <EntityList entities={roots} />
        )}
      </Panel>
    </motion.div>
  );
}
