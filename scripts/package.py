"""Create an offline VSIX with only the runtime files, using the Python standard library."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import json
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

root = Path(__file__).resolve().parent.parent
pkg = json.loads((root / "package.json").read_text(encoding="utf8"))
name, version = pkg["name"], pkg["version"]
dest = root / "dist" / f"{name}-{version}.vsix"
dest.parent.mkdir(exist_ok=True)
files = [root / f for f in ["package.json", "README.md", "LICENSE", "examples/power.cpp"]]
files.append(root / pkg["icon"])
files.append(root / "snippets/comments.code-snippets")
files.append(root / "CHANGELOG.md")
files.append(root / "media/flowchart.png")
files.extend(sorted((root / "src").glob("*.js")))
modules = root / "node_modules"
math = modules / "mathjax-full"
files += [math / "LICENSE", math / "package.json"]
files.extend(sorted((math / "js").rglob("*.js")))
mermaid = modules / "mermaid"
if json.loads((mermaid / "package.json").read_text(encoding="utf8"))["version"] != pkg["dependencies"]["mermaid"]:
    raise ValueError("Install the pinned Mermaid version before packaging")
files += [mermaid / "package.json", mermaid / "LICENSE", mermaid / "dist" / "mermaid.min.js"]
assert (math / "js" / "mathjax.js") in files
manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
<Metadata>
<Identity Language="en-US" Id="{name}" Version="{version}" Publisher="{pkg['publisher']}"/>
<DisplayName>{escape(pkg['displayName'])}</DisplayName>
<Description xml:space="preserve">{escape(pkg['description'])}</Description>
<Tags>{escape(','.join(pkg['keywords']))}</Tags>
<Categories>{escape(','.join(pkg['categories']))}</Categories>
<GalleryFlags>Public</GalleryFlags>
<Properties>
<Property Id="Microsoft.VisualStudio.Code.Engine" Value="{pkg['engines']['vscode']}"/>
<Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui,workspace"/>
<Property Id="Microsoft.VisualStudio.Services.Links.Source" Value="{escape(pkg['homepage'])}"/>
<Property Id="Microsoft.VisualStudio.Services.Links.Getstarted" Value="{escape(pkg['homepage'])}#quick-start"/>
<Property Id="Microsoft.VisualStudio.Services.Links.Support" Value="{escape(pkg['bugs']['url'])}"/>
<Property Id="Microsoft.VisualStudio.Services.Links.GitHub" Value="{escape(pkg['homepage'])}"/>
</Properties>
<License>extension/LICENSE</License>
<Icon>extension/{pkg['icon']}</Icon>
</Metadata>
<Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
<Dependencies/>
<Assets>
<Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/{pkg['icon']}" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Screenshots.1" Path="extension/media/flowchart.png" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true"/>
</Assets>
</PackageManifest>'''
types = {"png":"image/png", "vsixmanifest":"text/xml", "json":"application/json", "js":"application/javascript",
         "cjs":"application/javascript", "mjs":"application/javascript", "md":"text/markdown", "cpp":"text/plain"}
types["code-snippets"] = "application/json"
content = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
for ext, mime in types.items():
    content += f'<Default Extension="{ext}" ContentType="{mime}"/>'
for f in files:
    if f.suffix.lstrip(".") not in types:
        content += f'<Override PartName="/extension/{f.relative_to(root).as_posix()}" ContentType="text/plain"/>'
content += '</Types>'
with ZipFile(dest, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
    archive.writestr("extension.vsixmanifest", manifest)
    archive.writestr("[Content_Types].xml", content)
    for f in files:
        archive.write(f, "extension/" + f.relative_to(root).as_posix())
with ZipFile(dest) as archive:
    assert archive.testzip() is None
    for item in ("extension.vsixmanifest", "[Content_Types].xml"):
        ET.fromstring(archive.read(item))
print(dest, dest.stat().st_size, "bytes")
