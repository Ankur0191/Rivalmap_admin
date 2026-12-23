import Link from "next/link";
import type { ReactNode } from "react";

export function Metrics({items}:{items:{label:string;value:string|number;icon:ReactNode;href?:string}[]}) {
  return <div className="metrics">
    {items.map(({label,value,icon,href})=>{
      const content = <><span className="sub">{label}</span><strong>{value}</strong><span className="metricIcon">{icon}</span></>;
      return href ? <Link key={label} prefetch={false} href={href} className="metric">{content}</Link>
        : <div key={label} className="metric">{content}</div>;
    })}
  </div>;
}

export function Status({value}:{value:string}) {
  return <span className={value==="connected" ? "status ok" : "status"}>{(value || "Unknown").replaceAll("_"," ")}</span>;
}
