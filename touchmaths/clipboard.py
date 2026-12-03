"""Copy a question to the clipboard as a picture: Typst -> PDF -> PNG.

Role: run · Part of: touchmaths/snapshot · Pythonista only

    clipboard.copy_typst(source) -> (width, height) in pixels

The Typst page (snapshot.py) is sized to the question, so the picture is
just the question. wasmkit's Typst makes the PDF; PDFKit draws its page at
PIXELS_PER_POINT (pdfkit guide: thumbnail sizes are pixels); UIPasteboard
takes the image, checked by its change count (as mathsgen's card copy).
The last picture is also kept at LAST_PNG, to look at or share.

Call it off the UI thread: wasmkit then uses WebKit's engine (fast), and
nothing here touches the ui module.
"""
import ctypes
import os
import tempfile

from . import kits

# ---- Settings (editable) --------------------------------------------------
PIXELS_PER_POINT = 2.5      # 300 pt wide -> 750 px: sharp on an iPad, not huge
LAST_PNG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '.last_copy.png')


def copy_typst(source):
    pdf = kits.typst().compile(source)
    handle, path = tempfile.mkstemp(suffix='.pdf')
    with os.fdopen(handle, 'wb') as out:
        out.write(pdf)
    try:
        image, size = page_image(path)
        put_on_clipboard(image)
        save_png(image, LAST_PNG)
    finally:
        os.remove(path)
    return size


def page_image(path):
    """(UIImage of the PDF's first page, (width, height) in pixels)."""
    from objc_util import CGRect, CGSize, ObjCClass, ObjCInstance
    ObjCClass('NSBundle').bundleWithPath_('/System/Library/Frameworks/PDFKit.framework').load()
    document = ObjCClass('PDFDocument').alloc().initWithURL_(ObjCClass('NSURL').fileURLWithPath_(path))
    if document is None or int(document.pageCount()) < 1:
        raise RuntimeError('Typst made a PDF that PDFKit cannot open')
    page = document.pageAtIndex_(0)
    bounds = page.boundsForBox_(1, restype=CGRect, argtypes=[ctypes.c_long])
    width = int(round(bounds.size.width * PIXELS_PER_POINT))
    height = int(round(bounds.size.height * PIXELS_PER_POINT))
    pointer = page.thumbnailOfSize_forBox_(CGSize(width, height), 1,
                                          argtypes=[CGSize, ctypes.c_long], restype=ctypes.c_void_p)
    if not pointer:
        raise RuntimeError('PDFKit drew no picture of the page')
    return ObjCInstance(pointer), (width, height)


def put_on_clipboard(image):
    from objc_util import ObjCClass
    pasteboard = ObjCClass('UIPasteboard').generalPasteboard()
    before = pasteboard.changeCount()
    pasteboard.setImage_(image)
    if pasteboard.changeCount() == before:
        raise RuntimeError('The clipboard did not take the picture')


def save_png(image, path):
    from objc_util import ObjCInstance, c
    c.UIImagePNGRepresentation.argtypes = [ctypes.c_void_p]
    c.UIImagePNGRepresentation.restype = ctypes.c_void_p
    data = c.UIImagePNGRepresentation(image.ptr)
    if data:
        part = path + '.part'
        ObjCInstance(data).writeToFile_atomically_(part, True)
        os.replace(part, path)
