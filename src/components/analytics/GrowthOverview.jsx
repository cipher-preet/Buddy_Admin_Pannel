import React from "react";
import { ArrowUpRight } from "lucide-react";

const titles = { pages: ["Most visited pages", "Page visits", "pages"], clicks: ["Buttons and links people choose", "Clicks", "clicks"], sources: ["Where interested visitors come from", "Page visits", "sources"], interests: ["Features attracting attention", "Explorations", "interests"] };
const page = (value) => ({ "/": "Home", "/pricing": "Pricing", "/get-kukunotes": "Download options", "/contact": "Contact", "/about": "About", "/android": "Android", "/windows": "Windows", "/chrome-extension": "Chrome extension" }[value] || value);
const feature = (value) => ({ "meeting-notes": "Meeting notes & recording", assistant: "AI assistant", tasks: "Tasks", spaces: "Spaces", briefing: "Daily briefing", pricing: "Pricing", downloads: "Download options" }[value] || value);
const n = (value) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value);
export default function GrowthOverview({ data, go }) {
  const leadingPage = data.rows.find((row) => row.dimension === "pages");
  const leadingClick = data.rows.find((row) => row.dimension === "clicks");
  return <div className="growthOverview">
    <section className="growthDecisions"><h4>Where to focus next</h4><p>{leadingPage ? `${page(leadingPage.label)} leads this period with ${n(leadingPage.events)} page visits from ${n(leadingPage.visitors)} tracked visitors. Review its calls to action before investing in more traffic.` : "No page visits are recorded for this period. Confirm capture before assessing traffic or conversion."}</p>
      {leadingClick && <p>The most frequent recorded choice is <strong>{leadingClick.label}</strong> ({n(leadingClick.events)} clicks). Repeated clicks are not additional people.</p>}
      <div><button type="button" className="primaryButton" onClick={() => go("funnels")}>See conversion drop-off<ArrowUpRight size={15} /></button><button type="button" className="behaviourLink" onClick={() => go("retention")}>Are visitors returning?<ArrowUpRight size={14} /></button><button type="button" className="behaviourLink" onClick={() => go("errors")}>Check friction and errors<ArrowUpRight size={14} /></button></div>
    </section>
    {Object.entries(titles).map(([dimension, [title, metric, target]]) => {
      const rows = data.rows.filter((row) => row.dimension === dimension);
      const maximum = Math.max(1, ...rows.map((row) => Number(row.events)));
      return <section key={dimension} className="growthRanking"><header><div><h4>{title}</h4><p>{dimension === "sources" ? "Download interest counts unique visitors within each source. It is not completed installation or multi-touch attribution." : dimension === "clicks" ? "Action and page where it happened. New labels appear only after visitors load the updated website." : dimension === "pages" ? "Ranked by page visits. One visitor may view a page multiple times." : "Public feature exploration, not private app usage."}</p></div><button type="button" className="behaviourLink" onClick={() => go(target)}>Full report<ArrowUpRight size={14} /></button></header>
        {!rows.length ? <p className="growthEmpty">No matching activity recorded yet. This is not an estimate of zero demand.</p> : <div className="tableWrap"><table><thead><tr><th scope="col">{dimension === "pages" ? "Page" : dimension === "clicks" ? "Action · Page" : dimension === "sources" ? "Source" : "Feature"}</th><th scope="col">{metric}</th><th scope="col">Unique visitors</th>{dimension === "sources" && <><th scope="col">Download interest</th><th scope="col">Interest rate</th></>}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.label}-${index}`}><td><strong>{dimension === "pages" ? page(row.label) : dimension === "interests" ? feature(row.label) : row.label}</strong><div className="growthBar" aria-hidden="true"><span style={{ width: `${100 * Number(row.events) / maximum}%` }} /></div></td><td>{n(row.events)}</td><td>{n(row.visitors)}</td>{dimension === "sources" && <><td>{n(row.converters)}</td><td>{row.visitors > 0 ? `${n(100 * row.converters / row.visitors)}%` : "Not available"}</td></>}</tr>)}</tbody></table></div>}
      </section>;
    })}
    <p className="behaviourNotice">Registrations and paid activations are separate verified events. Do not treat anonymous website visits or download clicks as confirmed account creation, installations or revenue.</p>
  </div>;
}
