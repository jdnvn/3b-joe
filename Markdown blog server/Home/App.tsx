export default function App() {
 const {blog} = (window as any).__APP_CONFIG__;
 return <main className="blog"><header className="blog-header"><h1 className="site-name">Joe Donovan</h1></header><nav aria-label="Main navigation"><a href={blog}>Blog →</a></nav></main>;
}
