package alps

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"
)

// A panic on a goroutine that does not recover from it ends the process, and
// with it every session on the node. The recover of a request's handler does
// not reach a goroutine the request starts. So every goroutine alps starts,
// and every function it hands to another goroutine to run (time.AfterFunc,
// context.AfterFunc, http.Server.RegisterOnShutdown, sync.WaitGroup.Go,
// errgroup.Group.Go), recovers from a panic
// before it runs anything else: its first statements are defers, and one of
// them recovers. A goroutine that runs a named function holds that function
// to the same rule. A function made by safego.Func recovers by construction.
//
// The servers the browser tests run (internal/e2estack) are not alps, and are
// not held to it.
func TestEveryGoroutineRecovers(t *testing.T) {
	pkgs := parseModule(t)
	var bad []string
	checked := 0
	for _, dir := range sortedKeys(pkgs) {
		pkg := pkgs[dir]
		for _, f := range pkg.files {
			ast.Inspect(f.file, func(n ast.Node) bool {
				var fn ast.Expr
				var what string
				switch n := n.(type) {
				case *ast.GoStmt:
					fn, what = n.Call.Fun, "go statement"
				case *ast.CallExpr:
					i, handedTo := handsOff(n)
					if i < 0 || i >= len(n.Args) {
						return true
					}
					fn, what = n.Args[i], handedTo
				default:
					return true
				}
				checked++
				if !pkgs.recovers(pkg, f, fn) {
					bad = append(bad, pkg.fset.Position(n.Pos()).String()+": "+what)
				}
				return true
			})
		}
	}
	if checked < 20 {
		t.Fatalf("only %d goroutines found; the check no longer reads the code it is meant to", checked)
	}
	if len(bad) > 0 {
		t.Errorf("%d goroutines do not recover from a panic, and one there would end the process. "+
			"Begin each with a defer that calls recover, or start it with safego.Go or safego.Func:\n\t%s",
			len(bad), strings.Join(bad, "\n\t"))
	}
}

// handsOff reports which argument of call is a function another goroutine
// runs, and what takes it; -1 when none is.
func handsOff(call *ast.CallExpr) (int, string) {
	sel, ok := call.Fun.(*ast.SelectorExpr)
	if !ok {
		return -1, ""
	}
	switch sel.Sel.Name {
	case "AfterFunc":
		if x, ok := sel.X.(*ast.Ident); ok && (x.Name == "time" || x.Name == "context") {
			return 1, x.Name + ".AfterFunc"
		}
	case "RegisterOnShutdown":
		return 0, "RegisterOnShutdown"
	case "Go":
		// A group's Go, sync.WaitGroup's or errgroup's, takes the function
		// alone. safego.Go recovers by itself.
		if x, ok := sel.X.(*ast.Ident); ok && x.Name == "safego" {
			return -1, ""
		}
		if len(call.Args) == 1 {
			return 0, "Go"
		}
	}
	return -1, ""
}

// sync.WaitGroup.Go and errgroup.Group.Go run the function they are given on a
// goroutine of its own, and it is held to the same rule. safego.Go recovers
// by itself.
func TestAGoroutineAGroupStartsIsChecked(t *testing.T) {
	for call, want := range map[string]int{
		"wg.Go(func() { work() })":              0,
		"group.Go(func() error { return nil })": 0,
		`safego.Go("work", report, work)`:       -1,
	} {
		expr, err := parser.ParseExpr(call)
		if err != nil {
			t.Fatal(err)
		}
		if got, _ := handsOff(expr.(*ast.CallExpr)); got != want {
			t.Errorf("%s: the function handed off is argument %d, want %d", call, got, want)
		}
	}
}

const modulePath = "github.com/migadu/alps"

type parsedFile struct {
	file    *ast.File
	imports map[string]string // local name to the module directory it names
}

type parsedPackage struct {
	fset    *token.FileSet
	files   []parsedFile
	funcs   map[string][]*ast.FuncDecl // by name, without a receiver
	methods map[string][]*ast.FuncDecl // by name, of any receiver
}

// parsedModule is the module's packages by directory.
type parsedModule map[string]*parsedPackage

func parseModule(t *testing.T) parsedModule {
	t.Helper()
	fset := token.NewFileSet()
	pkgs := parsedModule{}
	err := filepath.WalkDir(".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			switch filepath.ToSlash(p) {
			case ".git", "frontend", "internal/e2estack", "build":
				return filepath.SkipDir
			}
			if d.Name() == "node_modules" || d.Name() == "testdata" {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(p, ".go") || strings.HasSuffix(p, "_test.go") {
			return nil
		}
		f, err := parser.ParseFile(fset, p, nil, parser.SkipObjectResolution)
		if err != nil {
			return err
		}
		dir := filepath.ToSlash(filepath.Dir(p))
		pkg := pkgs[dir]
		if pkg == nil {
			pkg = &parsedPackage{fset: fset, funcs: map[string][]*ast.FuncDecl{}, methods: map[string][]*ast.FuncDecl{}}
			pkgs[dir] = pkg
		}
		pf := parsedFile{file: f, imports: map[string]string{}}
		for _, imp := range f.Imports {
			ipath, _ := strconv.Unquote(imp.Path.Value)
			if ipath != modulePath && !strings.HasPrefix(ipath, modulePath+"/") {
				continue
			}
			name := path.Base(ipath)
			if imp.Name != nil {
				name = imp.Name.Name
			}
			rel := strings.TrimPrefix(strings.TrimPrefix(ipath, modulePath), "/")
			if rel == "" {
				rel = "."
			}
			pf.imports[name] = rel
		}
		pkg.files = append(pkg.files, pf)
		for _, decl := range f.Decls {
			fd, ok := decl.(*ast.FuncDecl)
			if !ok || fd.Body == nil {
				continue
			}
			if fd.Recv == nil {
				pkg.funcs[fd.Name.Name] = append(pkg.funcs[fd.Name.Name], fd)
			} else {
				pkg.methods[fd.Name.Name] = append(pkg.methods[fd.Name.Name], fd)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return pkgs
}

func sortedKeys(pkgs parsedModule) []string {
	dirs := make([]string, 0, len(pkgs))
	for dir := range pkgs {
		dirs = append(dirs, dir)
	}
	sort.Strings(dirs)
	return dirs
}

// resolve finds the declarations fn names: a function of the package, a
// function of another package of the module, or a method of the package by
// its name, whatever its receiver.
func (m parsedModule) resolve(pkg *parsedPackage, f parsedFile, fn ast.Expr) []*ast.FuncDecl {
	switch fn := fn.(type) {
	case *ast.Ident:
		return pkg.funcs[fn.Name]
	case *ast.SelectorExpr:
		if x, ok := fn.X.(*ast.Ident); ok {
			if dir, ok := f.imports[x.Name]; ok {
				if other := m[dir]; other != nil {
					return other.funcs[fn.Sel.Name]
				}
				return nil
			}
		}
		return pkg.methods[fn.Sel.Name]
	}
	return nil
}

// recovers reports whether fn, run on a goroutine of its own, recovers from a
// panic before it runs anything else.
func (m parsedModule) recovers(pkg *parsedPackage, f parsedFile, fn ast.Expr) bool {
	switch e := fn.(type) {
	case *ast.FuncLit:
		return m.bodyRecovers(pkg, f, e.Body)
	case *ast.CallExpr:
		// A function safego.Func made.
		if sel, ok := e.Fun.(*ast.SelectorExpr); ok && sel.Sel.Name == "Func" {
			if x, ok := sel.X.(*ast.Ident); ok && f.imports[x.Name] == "internal/safego" {
				return true
			}
		}
		return false
	}
	decls := m.resolve(pkg, f, fn)
	if len(decls) == 0 {
		return false
	}
	for _, d := range decls {
		if !m.bodyRecovers(pkg, f, d.Body) {
			return false
		}
	}
	return true
}

// bodyRecovers reports whether body begins with defers, one of which
// recovers.
func (m parsedModule) bodyRecovers(pkg *parsedPackage, f parsedFile, body *ast.BlockStmt) bool {
	for _, stmt := range body.List {
		d, ok := stmt.(*ast.DeferStmt)
		if !ok {
			return false
		}
		if lit, ok := d.Call.Fun.(*ast.FuncLit); ok {
			if callsRecover(lit.Body) {
				return true
			}
			continue
		}
		for _, decl := range m.resolve(pkg, f, d.Call.Fun) {
			if callsRecover(decl.Body) {
				return true
			}
		}
	}
	return false
}

// callsRecover reports whether body calls recover itself, as only a deferred
// function's own call of it stops a panic.
func callsRecover(body *ast.BlockStmt) bool {
	found := false
	ast.Inspect(body, func(n ast.Node) bool {
		switch n := n.(type) {
		case *ast.FuncLit:
			return false
		case *ast.CallExpr:
			if id, ok := n.Fun.(*ast.Ident); ok && id.Name == "recover" && len(n.Args) == 0 {
				found = true
			}
		}
		return !found
	})
	return found
}

// A recovered panic is a bug, and the stack where it began is all there is to
// find it by afterwards. So every recover that stops one keeps that stack:
// its function hands the value to safego.Recovered, which takes the stack
// while it still shows the panic, for the panic to be logged with it or
// carried in the error it becomes.
func TestEveryRecoverKeepsTheStack(t *testing.T) {
	pkgs := parseModule(t)
	var bad []string
	checked := 0
	for _, dir := range sortedKeys(pkgs) {
		pkg := pkgs[dir]
		for _, f := range pkg.files {
			ast.Inspect(f.file, func(n ast.Node) bool {
				var body *ast.BlockStmt
				switch n := n.(type) {
				case *ast.FuncDecl:
					body = n.Body
				case *ast.FuncLit:
					body = n.Body
				}
				if body == nil || !callsRecover(body) {
					return true
				}
				checked++
				if !callsDirectly(body, func(call *ast.CallExpr) bool {
					switch fn := call.Fun.(type) {
					case *ast.SelectorExpr:
						x, ok := fn.X.(*ast.Ident)
						return ok && fn.Sel.Name == "Recovered" && f.imports[x.Name] == "internal/safego"
					case *ast.Ident:
						return fn.Name == "Recovered" && dir == "internal/safego"
					}
					return false
				}) {
					bad = append(bad, pkg.fset.Position(n.Pos()).String())
				}
				return true
			})
		}
	}
	if checked < 20 {
		t.Fatalf("only %d recovers found; the check no longer reads the code it is meant to", checked)
	}
	if len(bad) > 0 {
		t.Errorf("%d recovers let the stack of the panic go. Hand the value to safego.Recovered:\n\t%s",
			len(bad), strings.Join(bad, "\n\t"))
	}
}

// callsDirectly reports whether body makes a call match accepts, outside the
// functions it declares.
func callsDirectly(body *ast.BlockStmt, match func(*ast.CallExpr) bool) bool {
	found := false
	ast.Inspect(body, func(n ast.Node) bool {
		switch n := n.(type) {
		case *ast.FuncLit:
			return false
		case *ast.CallExpr:
			if match(n) {
				found = true
			}
		}
		return !found
	})
	return found
}
